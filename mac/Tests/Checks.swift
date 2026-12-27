import Foundation

@main
struct Checks {
    static func main() throws {
        let valid = [
            "https://api.example.org/v1/chat/completions",
            "http://127.0.0.1:1234/v1/chat/completions",
            "http://localhost:11434/v1/chat/completions",
            "http://[::1]:8080/v1/chat/completions"
        ]
        for address in valid {
            precondition(Policy.endpoint(address)?.absoluteString == address, address)
        }
        let invalid = [
            "http://api.example.org", "https://user@localhost/", "http://localhost.example.org",
            "http://127.0.0.1@other.example.org", "http://[::]/", "http://127.0.0.1:999999",
            "http://localhost:0/", "javascript:alert(1)", "file:///etc/hosts", "",
            "https://example.org?key=value", "https://example.org/#key", "https://example.org/?",
            "https://example.org/a b", "http://localhost\\@test.example/", "https:///v1",
            "https://example.org/\nheader", "http://0.0.0.0/", "http://127.1/", "https://%40"
        ]
        for address in invalid {
            precondition(Policy.endpoint(address) == nil, address)
        }
        precondition(Policy.isSafeKey("local-demo"))
        precondition(!Policy.isSafeKey("a\nb"))
        precondition(!Policy.isSafeKey("a b"))
        precondition(!Policy.isSafeKey(String(repeating: "a", count: 8193)))
        for n in ["paper.json", "Speaking-01.wav", "练习 01.json"] {
            precondition(Policy.safeName(n), n)
        }
        for n in ["../a.json", ".hidden.json", "a.svg", "/tmp/abc.json", "a:b.json", "a\nb.wav"] {
            precondition(!Policy.safeName(n), n)
        }
        // Test builds have an isolated, memory-only substitute for Keychain.
        let provider = try Provider(["slot": "primary", "endpoint": valid[0]])
        let otherSite = try Provider(["slot": "primary", "endpoint": valid[1]])
        let otherSlot = try Provider(["slot": "secondary", "endpoint": valid[0]])
        try provider.set("unit-test-credential")
        precondition(provider.hasKey() && !otherSite.hasKey() && !otherSlot.hasKey())
        let body = #"{"model":"example","messages":[{"role":"user","content":"Original sample"}]}"#
        let storedArgs: [String: Any] = ["body": body, "useStored": true]
        let request = try provider.request(storedArgs)
        precondition(request.httpMethod == "POST" && request.httpBody == Data(body.utf8))
        precondition(request.value(forHTTPHeaderField: "Authorization") == "Bearer unit-test-credential")
        precondition((try? otherSite.request(storedArgs)) == nil)
        precondition((try? otherSlot.request(storedArgs)) == nil)
        precondition((try? provider.request(["body": "{}"])) == nil)
        let oneTime = try provider.request(["body": body, "key": "temporary"])
        precondition(oneTime.value(forHTTPHeaderField: "Authorization") == "Bearer temporary")
        let local = try otherSite.request(["body": body])
        precondition(local.value(forHTTPHeaderField: "Authorization") == nil)
        try provider.set("")
        precondition(!provider.hasKey())
        precondition((try? provider.request(storedArgs)) == nil)
        print("PASS model request structure, ephemeral key routing, slot and endpoint isolation, deletion")
        // Exercise the native response gate before any result reaches the renderer.
        // The two requests above use independent, synthetic fixture values.
        let header = request.value(forHTTPHeaderField: "Authorization")
        let safeReply = #"{"choices":[{"message":{"content":"{\"tasks\":[]}"}}]}"#
        let cleanReply = try ReviewCall.checkedResponse(Data(safeReply.utf8), authorization: header)
        precondition(cleanReply == safeReply)
        let reflected = [
            #"{"detail":"prefix unit-test-credential suffix"}"#,
            #"{"choices":[{"message":{"content":"unit-\u0074est-credential"}}]}"#,
            #"{"extra":{"unit-test-cre\u0064ential":"value"}}"#,
            #"{"choices":[{"message":{"content":"{\"reason\":\"unit-test-\\u0063redential\"}"}}]}"#
        ]
        for sample in reflected {
            do {
                _ = try ReviewCall.checkedResponse(Data(sample.utf8), authorization: header)
                fatalError("Review contained a reflected fixture value.")
            } catch let failure as BridgeError {
                precondition(!failure.message.contains("unit-test-credential"))
            }
        }
        let alternate = oneTime.value(forHTTPHeaderField: "Authorization")
        precondition((try? ReviewCall.checkedResponse(Data(#"{"value":"temporary"}"#.utf8),
                                                      authorization: alternate)) == nil)
        let unrelated = try ReviewCall.checkedResponse(Data(reflected[0].utf8), authorization: alternate)
        precondition(unrelated == reflected[0])
        precondition((try? ReviewCall.checkedResponse(Data([0xff]), authorization: nil)) == nil)
        print("PASS reviewer response gate, literal and decoded credential echoes, isolated requests, UTF-8")
        let profile = URL(fileURLWithPath: CommandLine.arguments[1], isDirectory: true)
        let store = try Store(directory: profile)
        do {
            let first = try ProfileLease(directory: profile)
            withExtendedLifetime(first) {
                precondition((try? ProfileLease(directory: profile)) == nil)
            }
        }
        let next = try ProfileLease(directory: profile)
        withExtendedLifetime(next) {
            precondition((try? ProfileLease(directory: profile)) == nil)
        }
        print("PASS second profile writer excluded, reopen after lease release")
        let empty = try store.read(.session)
        precondition(empty == "")
        let document = #"{"answers":{"1":"C"},"words":"测试"}"#
        try store.write(.session, text: document)
        try store.write(.paper, text: "{}")
        let reopened = try Store(directory: profile)
        let saved = try reopened.read(.session)
        precondition(saved == document)
        try reopened.write(.paper, text: "")
        let cleared = try reopened.read(.paper)
        precondition(cleared == "")
        let intact = try reopened.read(.session)
        precondition(intact == document)
        do {
            try store.write(.session, text: "invalid")
            fatalError("Invalid JSON was accepted")
        } catch {}
        let old = try reopened.read(.session)
        precondition(old == document)
        let contents = try FileManager.default.contentsOfDirectory(at: profile, includingPropertiesForKeys: nil)
        for file in contents {
            let perms = try FileManager.default.attributesOfItem(atPath: file.path)[.posixPermissions] as! NSNumber
            precondition(perms.intValue & 0o077 == 0)
        }
        try checkLibrary(in: profile)
        print("PASS macOS endpoint policy (\(valid.count + invalid.count)), key and export validation, atomic local persistence, clear, permissions")
    }
}
