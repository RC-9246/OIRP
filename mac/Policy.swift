import Foundation
import Darwin

enum Policy {
    static let maxFile = 160 * 1024 * 1024
    static let maxRequest = 96 * 1024 * 1024
    static let maxResponse = 8 * 1024 * 1024

    static func endpoint(_ value: String) -> URL? {
        guard value.utf8.count <= 4096,
              value.unicodeScalars.allSatisfy({ (33...126).contains($0.value) }),
              !value.contains("\\"), !value.contains("@"),
              let parsed = URLComponents(string: value),
              parsed.query == nil, parsed.fragment == nil,
              parsed.user == nil, parsed.password == nil,
              let host = parsed.host?.lowercased(), !host.isEmpty,
              let scheme = parsed.scheme?.lowercased(),
              let url = parsed.url, url.absoluteString == value,
              (1...65535).contains(parsed.port ?? 443) else { return nil }
        let local = ["127.0.0.1", "localhost", "[::1]", "::1"].contains(host)
        guard local || host.range(of: "^[a-z0-9][a-z0-9.-]*$", options: .regularExpression) != nil else { return nil }
        guard scheme == "https" || (local && scheme == "http") else { return nil }
        return url
    }

    static func isSafeKey(_ key: String) -> Bool {
        key.utf8.count <= 8192 && key.unicodeScalars.allSatisfy { (33...126).contains($0.value) }
    }

    static func safePaperName(_ name: String) -> Bool {
        name.utf8.count <= 155 && name.range(of: #"^[A-Za-z0-9_-]{1,150}\.(?:json|txt)\z"#, options: .regularExpression) != nil
    }

    static func safeName(_ name: String) -> Bool {
        !name.hasPrefix(".") && (1...160).contains(name.utf8.count)
            && name.rangeOfCharacter(from: CharacterSet(charactersIn: "/:\\").union(.controlCharacters)) == nil
            && ["json", "wav", "txt", "csv"].contains((name as NSString).pathExtension.lowercased())
    }
}

struct BridgeError: LocalizedError {
    let message: String
    var errorDescription: String? { message }
    init(_ message: String) { self.message = message }
}

/// Keep two copies of the app from writing competing snapshots. The OS releases
/// this lease at process exit, including a crash. Never unlink an active lock.
final class ProfileLease {
    private let descriptor: Int32
    init(directory: URL) throws {
        let path = directory.appendingPathComponent(".oirp-lock").path
        let fd = open(path, O_CREAT | O_RDWR | O_CLOEXEC | O_NOFOLLOW, 0o600)
        guard fd >= 0 else { throw BridgeError("The OIRP profile is unavailable.") }
        guard flock(fd, LOCK_EX | LOCK_NB) == 0 else {
            close(fd)
            throw BridgeError("OIRP is already open or this profile is in use. Return to the first window and close it before reopening.")
        }
        descriptor = fd
    }
    deinit { close(descriptor) }
}

/// The legacy profile files remain separate from the versioned paper library.
struct Store {
    enum File: String { case session = "session.json", paper = "paper.json" }
    let directory: URL
    init(directory: URL) throws {
        self.directory = directory
        try FileManager.default.createDirectory(at: directory, withIntermediateDirectories: true,
                                                attributes: [.posixPermissions: 0o700])
        try FileManager.default.setAttributes([.posixPermissions: 0o700], ofItemAtPath: directory.path)
    }
    func read(_ file: File) throws -> String {
        let url = directory.appendingPathComponent(file.rawValue)
        guard FileManager.default.fileExists(atPath: url.path) else { return "" }
        let meta = try url.resourceValues(forKeys: [.fileSizeKey, .isRegularFileKey, .isSymbolicLinkKey])
        guard meta.isRegularFile == true, meta.isSymbolicLink != true,
              let size = meta.fileSize, size <= Policy.maxFile else {
            throw BridgeError("The local document cannot be read.")
        }
        return try String(contentsOf: url, encoding: .utf8)
    }
    func write(_ file: File, text: String) throws {
        let url = directory.appendingPathComponent(file.rawValue)
        if text.isEmpty {
            if FileManager.default.fileExists(atPath: url.path) { try FileManager.default.removeItem(at: url) }
            return
        }
        guard text.utf8.count <= Policy.maxFile else { throw BridgeError("Document exceeds the local size limit.") }
        let data = Data(text.utf8)
        guard (try? JSONSerialization.jsonObject(with: data)) != nil else { throw BridgeError("Invalid JSON document.") }
        try data.write(to: url, options: .atomic)
        try FileManager.default.setAttributes([.posixPermissions: 0o600], ofItemAtPath: url.path)
    }
}
