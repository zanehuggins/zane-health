import Foundation
import SwiftUI
import WebKit

@MainActor
final class AppModel: ObservableObject {
    @Published var status = "Your workout plan is ready. Connect Bunny to load Activity history."
    @Published var isBusy = false
    @Published var showSync = false
    @Published private(set) var isConnected: Bool
    @Published private(set) var hasPendingEdits: Bool

    weak var webView: WKWebView?
    private let storage = ActivityStorage()
    private let api = BunnyActivityAPI()
    private let health = HealthSummaries()
    private var remoteVersion: Int?

    init() {
        isConnected = ActivityPassword.read() != nil
        hasPendingEdits = UserDefaults.standard.bool(forKey: "pendingActivityArchive")
    }

    func loadForWeb() -> [String: Any] {
        let archive = try? storage.load()
        return ["archive": (archive as Any?) ?? NSNull(), "status": status]
    }

    func loadChecks() -> [Bool] {
        UserDefaults.standard.array(forKey: "weeklyChecks") as? [Bool] ?? []
    }

    func saveChecks(_ checks: [Bool]) {
        UserDefaults.standard.set(checks, forKey: "weeklyChecks")
    }

    func hasLocalArchive() -> Bool {
        (try? storage.load()) != nil
    }

    func saveFromWeb(_ archive: [String: Any]) async -> String {
        do {
            try storage.save(archive)
            setPending(true)
            guard let password = ActivityPassword.read(), let version = remoteVersion else {
                status = "Saved on iPhone. Connect Bunny to sync across devices."
                return status
            }
            do {
                remoteVersion = try await api.put(archive: archive, version: version, password: password)
                setPending(false)
                status = "Saved on iPhone and synced to Bunny."
            } catch {
                status = "Saved on iPhone. Bunny sync needs attention: \(error.localizedDescription)"
            }
        } catch {
            status = "Could not save the iPhone archive: \(error.localizedDescription)"
        }
        return status
    }

    func connect(password: String) async {
        guard !password.isEmpty else { status = ActivityError.missingPassword.localizedDescription; return }
        isBusy = true
        defer { isBusy = false }
        do {
            let remote = try await api.get(password: password)
            try ActivityPassword.save(password)
            isConnected = true
            remoteVersion = remote.version
            if hasPendingEdits {
                status = ActivityError.pendingEdits.localizedDescription
            } else if let archive = remote.archive {
                try storage.save(archive)
                status = "Bunny connected. Activity history loaded."
                webView?.reload()
            } else {
                status = "Bunny connected. Import your archive in Activity, then upload it."
            }
        } catch {
            status = "Connection failed: \(error.localizedDescription)"
        }
    }

    func connectSaved() async {
        guard let password = ActivityPassword.read() else { showSync = true; return }
        await connect(password: password)
        if !hasPendingEdits { await syncHealth() }
    }

    func syncHealth() async {
        guard let password = ActivityPassword.read() else { status = ActivityError.missingPassword.localizedDescription; showSync = true; return }
        guard !hasPendingEdits else { status = ActivityError.pendingEdits.localizedDescription; return }
        isBusy = true
        defer { isBusy = false }
        do {
            status = "Reading Apple Health…"
            try await health.requestAccess()
            let summaries = try await health.recent(days: 30)
            let recentWorkouts = try await health.recentWorkouts(days: 30)
            let today = DateFormatter()
            today.dateFormat = "yyyy-MM-dd"
            let todayKey = today.string(from: Date())
            let moveUnit = (summaries[todayKey]?["move"] as? [String: Any])?["unit"] as? String ?? "CAL"
            let hourly = try await health.todayHourly(moveUnit: moveUnit)
            guard !summaries.isEmpty || !recentWorkouts.isEmpty else {
                status = "No activity summaries or workouts were available. Check Health permissions on your iPhone."
                return
            }
            for attempt in 0..<2 {
                let remote = try await api.get(password: password)
                guard var archive = try (remote.archive ?? storage.load()) else { throw ActivityError.missingArchive }
                var existing = archive["activitySummaries"] as? [String: [String: Any]] ?? [:]
                for (day, summary) in summaries {
                    var updated = summary
                    if day == todayKey, let hourly { updated["hourly"] = hourly }
                    else if let previousHourly = existing[day]?["hourly"] { updated["hourly"] = previousHourly }
                    existing[day] = updated
                }
                archive["activitySummaries"] = existing
                let added = appendNewWorkouts(recentWorkouts, to: &archive)
                do {
                    remoteVersion = try await api.put(archive: archive, version: remote.version, password: password)
                    try storage.save(archive)
                    setPending(false)
                    status = "Apple Health synced \(summaries.count) days and \(added) new workouts to Bunny."
                    webView?.reload()
                    return
                } catch {
                    if attempt == 1 { throw error }
                }
            }
        } catch {
            status = "Apple Health sync failed: \(error.localizedDescription)"
        }
    }

    func importArchive(from url: URL) {
        let access = url.startAccessingSecurityScopedResource()
        defer { if access { url.stopAccessingSecurityScopedResource() } }
        do {
            let data = try Data(contentsOf: url)
            guard let archive = try JSONSerialization.jsonObject(with: data) as? [String: Any] else { throw ActivityError.invalidArchive }
            try storage.save(archive)
            setPending(true)
            status = "Archive imported on iPhone. Upload it to Bunny when ready."
            webView?.reload()
        } catch {
            status = "Import failed: \(error.localizedDescription)"
        }
    }

    func uploadLocalCopy() async {
        guard let password = ActivityPassword.read() else { status = ActivityError.missingPassword.localizedDescription; return }
        isBusy = true
        defer { isBusy = false }
        do {
            guard let archive = try storage.load() else { throw ActivityError.missingArchive }
            let remote = try await api.get(password: password)
            remoteVersion = try await api.put(archive: archive, version: remote.version, password: password)
            setPending(false)
            status = "Your iPhone archive replaced the Bunny copy."
        } catch {
            status = "Upload failed: \(error.localizedDescription)"
        }
    }

    func disconnect() {
        ActivityPassword.remove()
        isConnected = false
        remoteVersion = nil
        status = "Bunny disconnected. The iPhone copy remains available."
    }

    private func setPending(_ value: Bool) {
        hasPendingEdits = value
        UserDefaults.standard.set(value, forKey: "pendingActivityArchive")
    }

    private func appendNewWorkouts(_ records: [HealthWorkoutRecord], to archive: inout [String: Any]) -> Int {
        var workouts = archive["workouts"] as? [[String: Any]] ?? []
        var raw = archive["raw"] as? [[String: Any]] ?? []
        var ids = Set(workouts.compactMap { $0["id"] as? String })
        var originalStarts = Set(raw.compactMap { ($0["start_time_ms"] as? NSNumber)?.int64Value })
        let withFraction = ISO8601DateFormatter()
        withFraction.formatOptions = [.withInternetDateTime, .withFractionalSeconds]
        let withoutFraction = ISO8601DateFormatter()
        let recordedStarts: [(String, Date)] = workouts.compactMap { workout in
            guard let activity = workout["activity"] as? String,
                  let text = workout["start"] as? String,
                  let date = withFraction.date(from: text) ?? withoutFraction.date(from: text)
            else { return nil }
            return (activity, date)
        }
        var added = 0
        for record in records {
            if ids.contains(record.id) || originalStarts.contains(record.startMilliseconds) { continue }
            if recordedStarts.contains(where: { $0.0 == record.activity && abs($0.1.timeIntervalSince(record.startDate)) < 120 }) { continue }
            var workout = record.workout
            workout["rawIndex"] = raw.count
            raw.append(record.raw)
            workouts.append(workout)
            ids.insert(record.id)
            originalStarts.insert(record.startMilliseconds)
            if let date = workout["date"] as? String,
               date > (archive["asOf"] as? String ?? "") { archive["asOf"] = date }
            added += 1
        }
        archive["workouts"] = workouts
        archive["raw"] = raw
        return added
    }
}
