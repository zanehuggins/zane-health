import Foundation
import HealthKit

struct HealthWorkoutRecord {
    let id: String
    let startMilliseconds: Int64
    let startDate: Date
    let activity: String
    let raw: [String: Any]
    let workout: [String: Any]
}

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
            store.requestAuthorization(toShare: [], read: [HKObjectType.activitySummaryType(), HKObjectType.workoutType()]) { completed, error in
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

    func recentWorkouts(days: Int = 30) async throws -> [HealthWorkoutRecord] {
        let start = Calendar.current.date(byAdding: .day, value: -(days - 1), to: Calendar.current.startOfDay(for: Date()))!
        let predicate = HKQuery.predicateForSamples(withStart: start, end: Date(), options: .strictStartDate)
        let samples = try await withCheckedThrowingContinuation { (continuation: CheckedContinuation<[HKWorkout], Error>) in
            let query = HKSampleQuery(sampleType: HKObjectType.workoutType(), predicate: predicate,
                                      limit: HKObjectQueryNoLimit,
                                      sortDescriptors: [NSSortDescriptor(key: HKSampleSortIdentifierStartDate, ascending: true)]) { _, result, error in
                if let error { continuation.resume(throwing: error) }
                else { continuation.resume(returning: result as? [HKWorkout] ?? []) }
            }
            store.execute(query)
        }
        let timestamp = ISO8601DateFormatter()
        timestamp.formatOptions = [.withInternetDateTime, .withFractionalSeconds]
        timestamp.timeZone = .current
        let day = DateFormatter()
        day.dateFormat = "yyyy-MM-dd"
        day.timeZone = .current
        return samples.map { sample in
            let activity: String
            switch sample.workoutActivityType {
            case .running: activity = "running"
            case .walking: activity = "walking"
            case .cycling: activity = "cycling"
            case .coreTraining: activity = "coreTraining"
            case .traditionalStrengthTraining: activity = "traditionalStrengthTraining"
            case .functionalStrengthTraining: activity = "functionalStrengthTraining"
            default: activity = "other"
            }
            let startMilliseconds = Int64((sample.startDate.timeIntervalSince1970 * 1_000).rounded())
            let endMilliseconds = Int64((sample.endDate.timeIntervalSince1970 * 1_000).rounded())
            let distance = sample.totalDistance?.doubleValue(for: .meter())
            let energyType = HKObjectType.quantityType(forIdentifier: .activeEnergyBurned)!
            let energy = sample.statistics(for: energyType)?.sumQuantity()?.doubleValue(for: .kilocalorie())
            let startString = timestamp.string(from: sample.startDate)
            let endString = timestamp.string(from: sample.endDate)
            let raw: [String: Any] = [
                "metric": "workout", "kind": "workout", "healthkit_uuid": sample.uuid.uuidString,
                "source_bundle_identifier": sample.sourceRevision.source.bundleIdentifier,
                "source_name": sample.sourceRevision.source.name,
                "start_time_ms": startMilliseconds, "end_time_ms": endMilliseconds,
                "start_time_local": startString, "end_time_local": endString,
                "activity": activity, "duration_sec": sample.duration,
                "total_distance_m": distance as Any? ?? NSNull(),
                "total_energy_kcal": energy as Any? ?? NSNull()
            ]
            let workout: [String: Any] = [
                "id": "hk-\(sample.uuid.uuidString.lowercased())",
                "date": day.string(from: sample.startDate), "start": startString, "end": endString,
                "activity": activity, "duration": sample.duration,
                "distance": distance as Any? ?? NSNull(), "energy": energy as Any? ?? NSNull(),
                "source": sample.sourceRevision.source.name, "status": "Apple Health",
                "excludeDuration": false, "note": ""
            ]
            return HealthWorkoutRecord(id: "hk-\(sample.uuid.uuidString.lowercased())",
                                       startMilliseconds: startMilliseconds,
                                       startDate: sample.startDate, activity: activity,
                                       raw: raw, workout: workout)
        }
    }
}
