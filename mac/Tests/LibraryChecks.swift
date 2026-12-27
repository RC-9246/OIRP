import Foundation

func checkLibrary(in folder: URL) throws {
    let fs = FileManager.default
    let legacy = try Store(directory: folder)
    let old = #"{"title":"Legacy library fixture","version":1}"#
    try legacy.write(.paper, text: old)
    let active = try legacy.read(.session)
    let library = folder.appendingPathComponent("Library", isDirectory: true)
    let a = "p-0123456789abcdef0123456789abcdef"
    let b = "p-ffffffffffffffffffffffffffffffff"
    let first = try LibraryRecord(a)
    let second = try LibraryRecord(b)
    let index = try LibraryRecord("index")
    let indexPath = library.appendingPathComponent("index.json")
    let firstPath = library.appendingPathComponent(a + ".json")
    let secondPath = library.appendingPathComponent(b + ".json")
    let invalid = [nil, "", "index.", "Index", "INDEX", "index.json", "index\n", "index\0",
                   "../paper", "paper", "p-", String(a.dropLast()), a + "x", a + "\n", a.uppercased(),
                   "p-0123456789abcdef0123456789abcdeg", "p-0123456789abcdef0123456789abcde/",
                   "p-０123456789abcdef0123456789abcdef", "p-" + String(repeating: "f", count: 2048)]
    for id in invalid {
        precondition((try? LibraryRecord(id)) == nil)
    }
    for name in ["Exam-01.json", "AI_prompt.txt", String(repeating: "x", count: 150) + ".json"] {
        precondition(Policy.safePaperName(name))
    }
    for name in ["", ".json", "OIRP.draft.json", "A B.txt", "paper.txt\n", "题.json", String(repeating: "x", count: 151) + ".json", "x.aac", "x.wav", "x.csv", "x.pdf", "../paper.json", "A\nB.txt",
                 "C:\\paper.json", "x.json.exe", "a\u{202e}b.txt", "a" + String(repeating: "题", count: 52) + ".txt"] {
        precondition(!Policy.safePaperName(name))
    }
    let noIndex = try index.read(from: folder)
    precondition(noIndex == "")
    try first.write("", in: folder)
    precondition(!fs.fileExists(atPath: library.path))
    let doc = #"{"title":"新试卷","answer":["river"]}"#
    let updated = #"{"title":"A revision","version":1}"#
    try first.write(doc, in: folder)
    try second.write(updated, in: folder)
    try index.write(#"{"revision":1}"#, in: folder)
    let reopened = try Store(directory: folder)
    let fromDisk = try first.read(from: reopened.directory)
    precondition(fromDisk == doc)
    let permissions = try [library, indexPath, firstPath, secondPath].map {
        try fs.attributesOfItem(atPath: $0.path)[.posixPermissions] as! NSNumber
    }
    precondition(permissions.map(\.intValue) == [0o700, 0o600, 0o600, 0o600])
    precondition((try? first.write("not JSON", in: folder)) == nil)
    let retained = try first.read(from: folder)
    precondition(retained == doc)
    try first.write(updated, in: folder)
    let reread = try first.read(from: folder)
    precondition(reread == updated)
    try first.write("", in: folder)
    try first.write("", in: folder)
    let missing = try first.read(from: folder)
    let untouched = try second.read(from: folder)
    precondition(missing == "" && untouched == updated)
    let edge = "{\"info\":\"" + String(repeating: "x", count: 4 * 1024 * 1024 - 11) + "\"}"
    precondition(edge.utf8.count == 4 * 1024 * 1024)
    try index.write(edge, in: folder)
    precondition((try? index.write(edge + " ", in: folder)) == nil)
    let boundary = try index.read(from: folder)
    precondition(boundary == edge)
    let larger = "{\"题\":\"" + String(repeating: "字", count: 2 * 1024 * 1024) + "\"}"
    precondition((try? index.write(larger, in: folder)) == nil)
    try first.write(larger, in: folder)
    let bigger = try first.read(from: folder)
    precondition(bigger == larger)
    try first.write("", in: folder)
    // Use a sparse file to check the read limit without allocating 160 MiB.
    precondition(fs.createFile(atPath: firstPath.path, contents: nil))
    let large = try FileHandle(forWritingTo: firstPath)
    try large.truncate(atOffset: UInt64(Policy.maxFile + 1))
    try large.close()
    precondition((try? first.read(from: folder)) == nil)
    try fs.removeItem(at: firstPath)
    try fs.createSymbolicLink(at: firstPath, withDestinationURL: secondPath)
    precondition((try? first.read(from: folder)) == nil)
    precondition((try? first.write(doc, in: folder)) == nil)
    precondition((try? first.write("", in: folder)) == nil)
    try fs.removeItem(at: firstPath)
    let after = try second.read(from: folder)
    precondition(after == updated)
    try fs.createDirectory(at: firstPath, withIntermediateDirectories: false)
    precondition((try? first.write("", in: folder)) == nil)
    precondition(fs.fileExists(atPath: firstPath.path))
    try fs.removeItem(at: firstPath)
    let aside = folder.appendingPathComponent("original", isDirectory: true)
    try fs.moveItem(at: library, to: aside)
    try fs.createSymbolicLink(at: library, withDestinationURL: aside)
    precondition((try? index.read(from: folder)) == nil)
    precondition((try? first.write(doc, in: folder)) == nil)
    precondition((try? second.write("", in: folder)) == nil)
    try fs.removeItem(at: library)
    try fs.moveItem(at: aside, to: library)
    let names = try fs.contentsOfDirectory(atPath: library.path)
    precondition(names.sorted() == ["index.json", b + ".json"])
    let legacyPaper = try legacy.read(.paper)
    let restoredSession = try legacy.read(.session)
    precondition(legacyPaper == old && restoredSession == active)
    print("PASS Mac library IDs, UTF-8 boundaries, independent records, atomic replacement, legacy files, export names and private storage")
}
