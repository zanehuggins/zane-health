import Foundation
import HealthKit

enum HealthSummaryError: LocalizedError {
    case unavailable
    case authorizationFailed

    var errorDescription: String? {
        switch self {
        case .unavailable: "Apple Health is unavailable on this device."
        case .authorizationFailed: "Apple Health could not grant activity summary access."
        }
    }
}

final class HealthSummaries {
    private let store = HKHealthStore()

    func requestAccess() async throws {
        guard HKHealthStore.isHealthDataAvailable() else { throw HealthSummaryError.unavailable }
        try await withCheckedThrowingContinuation { (continuation: CheckedContinuation<Void, Error>) in
            store.requestAuthorization(toShare: [], read: [HKObjectType.activitySummaryType()]) { completed, error in
                if let error { continuation.resume(throwing: error) }
                else if completed { continuation.resume() }
                else { continuation.resume(throwing: HealthSummaryError.authorizationFailed) }
            }
        }
    }

    func recent(days: Int = 30) async throws -> [String: [String: Any]] {
        let calendar = Calendar.current
        let firstDate = calendar.date(byAdding: .day, value: -(days - 1), to: calendar.startOfDay(for: Date()))!
        let lastDate = calendar.date(byAdding: .day, value: 1, to: calendar.startOfDay(for: Date()))!
        var start = calendar.dateComponents([.year, .month, .day], from: firstDate)
        var end = calendar.dateComponents([.year, .month, .day], from: lastDate)
        start.calendar = calendar
        end.calendar = calendar
        let predicate = HKQuery.predicate(forActivitySummariesBetweenStart: start, end: end)
        let summaries = try await withCheckedThrowingContinuation { (continuation: CheckedContinuation<[HKActivitySummary], Error>) in
            let query = HKActivitySummaryQuery(predicate: predicate) { _, result, error in
                if let error { continuation.resume(throwing: error) }
                else { continuation.resume(returning: result ?? []) }
            }
            store.execute(query)
        }
        let timestamp = ISO8601DateFormatter().string(from: Date())
        var result: [String: [String: Any]] = [:]
        for summary in summaries {
            let components = summary.dateComponents(for: calendar)
            guard let year = components.year, let month = components.month, let day = components.day else { continue }
            let key = String(format: "%04d-%02d-%02d", year, month, day)
            let moveUnit: HKUnit = summary.activityMoveMode == .appleMoveTime ? .minute() : .kilocalorie()
            let moveValue = summary.activityMoveMode == .appleMoveTime ? summary.appleMoveTime : summary.activeEnergyBurned
            let moveGoal = summary.activityMoveMode == .appleMoveTime ? summary.appleMoveTimeGoal : summary.activeEnergyBurnedGoal
            result[key] = [
                "move": ["value": moveValue.doubleValue(for: moveUnit), "goal": moveGoal.doubleValue(for: moveUnit), "unit": summary.activityMoveMode == .appleMoveTime ? "MIN" : "CAL"],
                "exercise": ["value": summary.appleExerciseTime.doubleValue(for: .minute()), "goal": summary.appleExerciseTimeGoal.doubleValue(for: .minute()), "unit": "MIN"],
                "stand": ["value": summary.appleStandHours.doubleValue(for: .count()), "goal": summary.appleStandHoursGoal.doubleValue(for: .count()), "unit": "HRS"],
                "source": "appleHealth",
                "updatedAt": timestamp
            ]
        }
        return result
    }
}
