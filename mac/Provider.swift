import Foundation
import Security

/// Only the host process can read credentials. Each slot is bound to one exact endpoint.
struct Provider {
    let slot: String
    let endpoint: String

    init(_ input: [String: Any]) throws {
        guard let slot = input["slot"] as? String, ["primary", "secondary"].contains(slot),
              let address = input["endpoint"] as? String else { throw BridgeError("Choose a valid reviewer.") }
        self.slot = slot
        self.endpoint = address
    }

    #if UITEST
    // UI tests never touch a user's Keychain.
    private static var simulated = [String: (String, String)]()
    func set(_ key: String) throws {
        guard key.isEmpty || (Policy.endpoint(endpoint) != nil && Policy.isSafeKey(key)) else {
            throw BridgeError("Invalid endpoint or key.")
        }
        Self.simulated[slot] = key.isEmpty ? nil : (endpoint, key)
    }
    func hasKey() -> Bool { Self.simulated[slot]?.0 == endpoint }
    private func readKey() throws -> String {
        guard hasKey(), let key = Self.simulated[slot]?.1 else { throw BridgeError("No key for this endpoint.") }
        return key
    }
    #else
    private var query: [String: Any] {
        [kSecClass as String: kSecClassGenericPassword,
         kSecAttrService as String: "org.oirp.desktop.model",
         kSecAttrAccount as String: slot]
    }
    private let keyProblem = BridgeError("Could not access the local Keychain. Unlock it or enter the key for this session.")
    func set(_ key: String) throws {
        let filter = query
        if key.isEmpty {
            let status = SecItemDelete(filter as CFDictionary)
            guard status == errSecSuccess || status == errSecItemNotFound else { throw keyProblem }
            return
        }
        guard Policy.endpoint(endpoint) != nil, Policy.isSafeKey(key) else {
            throw BridgeError("Invalid endpoint or key.")
        }
        let properties: [String: Any] = [
            kSecAttrGeneric as String: Data(endpoint.utf8),
            kSecAttrLabel as String: "OIRP – \(slot) reviewer",
            kSecValueData as String: Data(key.utf8)
        ]
        var status = SecItemUpdate(filter as CFDictionary, properties as CFDictionary)
        if status == errSecItemNotFound {
            status = SecItemAdd(filter.merging(properties) { _, new in new } as CFDictionary, nil)
        }
        guard status == errSecSuccess else { throw keyProblem }
    }
    func hasKey() -> Bool {
        guard Policy.endpoint(endpoint) != nil else { return false }
        var filter = query
        filter[kSecReturnAttributes as String] = true
        var result: CFTypeRef?
        guard SecItemCopyMatching(filter as CFDictionary, &result) == errSecSuccess,
              let attrs = result as? [String: Any] else { return false }
        return attrs[kSecAttrGeneric as String] as? Data == Data(endpoint.utf8)
    }
    private func readKey() throws -> String {
        var filter = query
        filter[kSecReturnAttributes as String] = true
        filter[kSecReturnData as String] = true
        var result: CFTypeRef?
        guard SecItemCopyMatching(filter as CFDictionary, &result) == errSecSuccess,
              let attrs = result as? [String: Any],
              attrs[kSecAttrGeneric as String] as? Data == Data(endpoint.utf8),
              let data = attrs[kSecValueData as String] as? Data,
              let key = String(data: data, encoding: .utf8), !key.isEmpty else {
            throw BridgeError("No available key for this endpoint. Check the address and the Keychain.")
        }
        return key
    }
    #endif

    func request(_ args: [String: Any]) throws -> URLRequest {
        guard let url = Policy.endpoint(endpoint),
              let body = args["body"] as? String, body.utf8.count <= Policy.maxRequest else {
            throw BridgeError("Supply a full HTTPS or loopback URL without a query. Maximum request size is 96 MiB.")
        }
        let bytes = Data(body.utf8)
        guard let payload = try? JSONSerialization.jsonObject(with: bytes) as? [String: Any],
              let model = payload["model"] as? String, !model.isEmpty,
              let messages = payload["messages"] as? [[String: Any]], !messages.isEmpty else {
            throw BridgeError("Expected a chat request with a model and messages.")
        }
        let key = try (args["useStored"] as? Bool == true) ? readKey() : (args["key"] as? String ?? "")
        guard Policy.isSafeKey(key) else { throw BridgeError("Invalid key characters.") }
        var request = URLRequest(url: url)
        request.httpMethod = "POST"
        request.httpBody = bytes
        request.setValue("application/json", forHTTPHeaderField: "Content-Type")
        request.setValue("application/json", forHTTPHeaderField: "Accept")
        if !key.isEmpty { request.setValue("Bearer " + key, forHTTPHeaderField: "Authorization") }
        return request
    }
}

/// A separate ephemeral session per explicit review. All delegate callbacks run serially.
final class ReviewCall: NSObject, URLSessionDataDelegate, @unchecked Sendable {
    private var data = Data()
    private var problem: String?
    private var authorization: String?
    private let complete: (String?, String?) -> Void
    init(complete: @escaping (String?, String?) -> Void) { self.complete = complete }

    // Match the Windows host's threshold. Very short local model placeholders
    // can also be common words. Never include the matched text in a diagnostic.
    static func checkedResponse(_ bytes: Data, authorization: String?) throws -> String {
        guard let raw = String(data: bytes, encoding: .utf8) else {
            throw BridgeError("The reviewer returned invalid text.")
        }
        let prefix = "Bearer "
        guard let header = authorization, header.hasPrefix(prefix) else { return raw }
        let token = String(header.dropFirst(prefix.count))
        guard token.utf8.count >= 8 else { return raw }
        let withheld = BridgeError("Review withheld because the provider echoed a credential.")
        func matches(_ value: Any) -> Bool {
            if let text = value as? String { return text.range(of: token, options: .literal) != nil }
            if let array = value as? [Any] { return array.contains(where: matches) }
            if let dict = value as? [String: Any] {
                return dict.contains { matches($0.key) || matches($0.value) }
            }
            return false
        }
        if matches(raw) { throw withheld }
        // The transport envelope and the JSON rubric inside message.content
        // are parsed separately by the renderer. Inspect both decoded layers.
        guard let outer = try? JSONSerialization.jsonObject(with: bytes) else {
            throw BridgeError("The reviewer returned invalid JSON.")
        }
        if matches(outer) { throw withheld }
        let choices = (outer as? [String: Any])?["choices"] as? [[String: Any]]
        for choice in choices ?? [] {
            guard let message = choice["message"] as? [String: Any],
                  let text = message["content"] as? String, text.contains("\\"),
                  let first = text.firstIndex(of: "{"), let last = text.lastIndex(of: "}"),
                  first < last else { continue }
            // Allow the same optional Markdown fence as the JSON reviewer.
            let rubric = Data(text[first...last].utf8)
            if let decoded = try? JSONSerialization.jsonObject(with: rubric), matches(decoded) {
                throw withheld
            }
        }
        return raw
    }

    func start(_ request: URLRequest) {
        authorization = request.value(forHTTPHeaderField: "Authorization")
        let config = URLSessionConfiguration.ephemeral
        config.urlCache = nil
        config.urlCredentialStorage = nil
        config.httpCookieStorage = nil
        config.httpShouldSetCookies = false
        config.requestCachePolicy = .reloadIgnoringLocalCacheData
        config.timeoutIntervalForRequest = 180
        config.timeoutIntervalForResource = 300
        let session = URLSession(configuration: config, delegate: self, delegateQueue: nil)
        session.dataTask(with: request).resume()
        session.finishTasksAndInvalidate()
    }

    func urlSession(_ session: URLSession, task: URLSessionTask,
                    willPerformHTTPRedirection response: HTTPURLResponse, newRequest request: URLRequest,
                    completionHandler: @escaping (URLRequest?) -> Void) {
        problem = "Redirect blocked. Specify the final endpoint."
        completionHandler(nil)
    }

    func urlSession(_ session: URLSession, dataTask: URLSessionDataTask, didReceive response: URLResponse,
                    completionHandler: @escaping (URLSession.ResponseDisposition) -> Void) {
        if let http = response as? HTTPURLResponse, !(200..<300).contains(http.statusCode) {
            problem = problem ?? "Reviewer returned HTTP \(http.statusCode). Check the endpoint, model and credentials."
        }
        if response.expectedContentLength > Policy.maxResponse { problem = "Review exceeds 8 MiB." }
        completionHandler(problem == nil ? .allow : .cancel)
    }

    func urlSession(_ session: URLSession, dataTask: URLSessionDataTask, didReceive bytes: Data) {
        guard data.count + bytes.count <= Policy.maxResponse else {
            problem = "Review exceeds 8 MiB."
            dataTask.cancel()
            return
        }
        data.append(bytes)
    }

    func urlSession(_ session: URLSession, task: URLSessionTask, didCompleteWithError error: Error?) {
        defer { authorization = nil; data = Data() }
        let reply: (String?, String?)
        if let problem {
            reply = (nil, problem)
        } else if error != nil {
            reply = (nil, "Could not connect to the reviewer. Check availability and TLS.")
        } else {
            do {
                reply = (try Self.checkedResponse(data, authorization: authorization), nil)
            } catch {
                reply = (nil, (error as? BridgeError)?.message ?? "Invalid reviewer response.")
            }
        }
        DispatchQueue.main.async { self.complete(reply.0, reply.1) }
    }
}
