// Exercise the same Provider and URLSession delegate as the desktop client.
// Compile only with UITEST, so this binary has no real Keychain adapter.
#if UITEST
import Foundation
@main
struct LoopbackBridge {
    static func main() throws {
        let bytes = FileHandle.standardInput.readDataToEndOfFile()
        guard let args = try JSONSerialization.jsonObject(with: bytes) as? [String: Any],
              args["op"] == nil, args["key"] == nil, args["useStored"] as? Bool == false,
              let endpoint = args["endpoint"] as? String,
              let url = URL(string: endpoint), let port = url.port, port > 0,
              endpoint == "http://127.0.0.1:\(port)/v1/chat/completions" else {
            throw BridgeError("Only unauthenticated local fixture endpoints are permitted.")
        }
        let request = try Provider(args).request(args)
        ReviewCall { text, error in
            let output = text.map { ["response": $0] } ?? ["error": error ?? "No reply"]
            guard let data = try? JSONSerialization.data(withJSONObject: output) else { exit(1) }
            FileHandle.standardOutput.write(data)
            exit(0)
        }.start(request)
        dispatchMain()
    }
}
#else
#error("Compile this local-only integration fixture with -D UITEST.")
#endif
