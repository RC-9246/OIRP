import Foundation
import Darwin

/// Library records share the desktop profile lease and the serial documents queue.
/// The renderer supplies a logical ID, never a filename, directory or URL.
struct LibraryRecord {
    private let name: String
    private let limit: Int

    init(_ id: String?) throws {
        guard let id else { throw BridgeError("Missing library record ID.") }
        if id == "index" {
            limit = 4 * 1024 * 1024
        } else {
            guard id.utf8.count == 34, id.hasPrefix("p-"),
                  id.utf8.dropFirst(2).allSatisfy({ (48...57).contains($0) || (97...102).contains($0) }) else {
                throw BridgeError("Invalid library record ID.")
            }
            limit = Policy.maxFile
        }
        name = id + ".json"
    }

    private static let unavailable = BridgeError("The local paper library is unavailable.")
    private static let failed = BridgeError("Could not save the local paper. Check available storage.")

    // Use the same directory handle for the whole transaction, including cleanup.
    private func openLibrary(in profile: URL, create: Bool) throws -> Int32? {
        let flags = O_RDONLY | O_CLOEXEC | O_DIRECTORY | O_NOFOLLOW
        let root = open(profile.path, flags)
        guard root >= 0 else { throw Self.unavailable }
        defer { close(root) }
        if create && mkdirat(root, "Library", 0o700) != 0 && errno != EEXIST { throw Self.unavailable }
        let directory = openat(root, "Library", flags)
        if directory < 0 && !create && errno == ENOENT { return nil }
        guard directory >= 0 else { throw Self.unavailable }
        var info = stat()
        guard fstat(directory, &info) == 0, info.st_uid == geteuid() else {
            close(directory)
            throw Self.unavailable
        }
        return directory
    }

    private func regular(_ info: stat) -> Bool {
        (info.st_mode & S_IFMT) == S_IFREG && info.st_uid == geteuid() && info.st_nlink == 1
    }

    func read(from profile: URL) throws -> String {
        guard let directory = try openLibrary(in: profile, create: false) else { return "" }
        defer { close(directory) }
        let fd = openat(directory, name, O_RDONLY | O_NOFOLLOW | O_CLOEXEC | O_NONBLOCK)
        if fd < 0 && errno == ENOENT { return "" }
        guard fd >= 0 else { throw Self.unavailable }
        let file = FileHandle(fileDescriptor: fd, closeOnDealloc: true)
        defer { try? file.close() }
        var info = stat()
        guard fstat(fd, &info) == 0, regular(info), info.st_size > 0, info.st_size <= limit,
              let data = try file.read(upToCount: Int(info.st_size) + 1),
              data.count == info.st_size, let text = String(data: data, encoding: .utf8) else {
            throw BridgeError("The local paper record is unreadable or exceeds its size limit.")
        }
        return text
    }

    func write(_ text: String, in profile: URL) throws {
        guard text.utf8.count <= limit else { throw BridgeError("The library record is too large.") }
        let data = Data(text.utf8)
        if !text.isEmpty && (try? JSONSerialization.jsonObject(with: data)) == nil {
            throw BridgeError("Invalid library JSON.")
        }
        guard let directory = try openLibrary(in: profile, create: !text.isEmpty) else { return }
        defer { close(directory) }
        var info = stat()
        let exists = fstatat(directory, name, &info, AT_SYMLINK_NOFOLLOW) == 0
        guard exists ? regular(info) : errno == ENOENT else { throw Self.unavailable }
        if text.isEmpty {
            if exists && unlinkat(directory, name, 0) != 0 { throw Self.failed }
            return
        }
        let temp = ".writing-" + UUID().uuidString
        let fd = openat(directory, temp, O_CREAT | O_EXCL | O_WRONLY | O_CLOEXEC | O_NOFOLLOW, 0o600)
        guard fd >= 0 else { throw Self.failed }
        let file = FileHandle(fileDescriptor: fd, closeOnDealloc: true)
        do {
            try file.write(contentsOf: data)
            try file.synchronize()
            try file.close()
            guard renameat(directory, temp, directory, name) == 0 else { throw Self.failed }
        } catch {
            try? file.close()
            unlinkat(directory, temp, 0)
            throw Self.failed
        }
    }
}
