import Foundation
import Security

enum ActivityError: LocalizedError {
    case invalidArchive
    case missingArchive
    case missingPassword
    case pendingEdits
    case server(String)

    var errorDescription: String? {
        switch self {
        case .invalidArchive: return "This file is not a Lean Runner activity archive."
        case .missingArchive: return "Connect Bunny or import your workout archive first."
        case .missingPassword: return "Enter your Activity password to connect Bunny."
        case .pendingEdits: return "Local edits are waiting. Upload your iPhone copy or export it before refreshing from Bunny."
        case .server(let message): return message
        }
    }
}

struct ActivityStorage {
    private var fileURL: URL {
        let directory = FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0]
        return directory.appendingPathComponent("activity-archive.json")
    }

    func load() throws -> [String: Any]? {
        guard FileManager.default.fileExists(atPath: fileURL.path) else { return nil }
        let object = try JSONSerialization.jsonObject(with: Data(contentsOf: fileURL))
        guard let archive = object as? [String: Any] else { throw ActivityError.invalidArchive }
        return archive
    }

    func save(_ archive: [String: Any]) throws {
        guard archive["schema"] as? String == "zane-workout-archive-v1",
              archive["workouts"] is [[String: Any]], archive["raw"] is [Any]
        else { throw ActivityError.invalidArchive }
        let directory = fileURL.deletingLastPathComponent()
        try FileManager.default.createDirectory(at: directory, withIntermediateDirectories: true)
        let data = try JSONSerialization.data(withJSONObject: archive)
        try data.write(to: fileURL, options: .atomic)
    }
}

enum ActivityPassword {
    private static let account = "lean-runner-activity"
    private static let service = "org.fullcircledesign.LeanRunner"

    static func read() -> String? {
        let query: [String: Any] = [
            kSecClass as String: kSecClassGenericPassword,
            kSecAttrService as String: service,
            kSecAttrAccount as String: account,
            kSecReturnData as String: true,
            kSecMatchLimit as String: kSecMatchLimitOne
        ]
        var result: CFTypeRef?
        guard SecItemCopyMatching(query as CFDictionary, &result) == errSecSuccess,
              let data = result as? Data else { return nil }
        return String(data: data, encoding: .utf8)
    }

    static func save(_ password: String) throws {
        let query: [String: Any] = [kSecClass as String: kSecClassGenericPassword, kSecAttrService as String: service, kSecAttrAccount as String: account]
        SecItemDelete(query as CFDictionary)
        let attributes: [String: Any] = query.merging([
            kSecValueData as String: Data(password.utf8),
            kSecAttrAccessible as String: kSecAttrAccessibleAfterFirstUnlockThisDeviceOnly
        ]) { _, new in new }
        let result = SecItemAdd(attributes as CFDictionary, nil)
        guard result == errSecSuccess else { throw ActivityError.server("Could not save the Activity password in Keychain.") }
    }

    static func remove() {
        let query: [String: Any] = [kSecClass as String: kSecClassGenericPassword, kSecAttrService as String: service, kSecAttrAccount as String: account]
        SecItemDelete(query as CFDictionary)
    }
}

struct BunnyActivityAPI {
    private let endpoint = URL(string: "https://lean-runner-activity-api-5o6ur.bunny.run/activity")!

    func get(password: String) async throws -> (archive: [String: Any]?, version: Int) {
        let object = try await request(method: "GET", password: password)
        return (object["archive"] as? [String: Any], object["version"] as? Int ?? 0)
    }

    func put(archive: [String: Any], version: Int, password: String) async throws -> Int {
        let object = try await request(method: "PUT", password: password, body: ["archive": archive, "version": version])
        guard let newVersion = object["version"] as? Int else { throw ActivityError.server("Bunny did not return an archive version.") }
        return newVersion
    }

    private func request(method: String, password: String, body: [String: Any]? = nil) async throws -> [String: Any] {
        var request = URLRequest(url: endpoint)
        request.httpMethod = method
        request.cachePolicy = .reloadIgnoringLocalCacheData
        request.timeoutInterval = 30
        request.setValue("Bearer \(password)", forHTTPHeaderField: "Authorization")
        if let body {
            request.setValue("application/json", forHTTPHeaderField: "Content-Type")
            request.httpBody = try JSONSerialization.data(withJSONObject: body)
        }
        let (data, response) = try await URLSession.shared.data(for: request)
        guard let response = response as? HTTPURLResponse else { throw ActivityError.server("Bunny did not respond.") }
        let object = (try? JSONSerialization.jsonObject(with: data)) as? [String: Any] ?? [:]
        guard (200..<300).contains(response.statusCode) else {
            throw ActivityError.server(object["error"] as? String ?? "Bunny request failed (\(response.statusCode)).")
        }
        return object
    }
}
