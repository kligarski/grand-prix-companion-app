import ActivityKit
import ExpoModulesCore

/// Starts, updates and ends the race Live Activity for useRaceActivity (src/liveActivity).
public final class RaceActivityModule: Module {
  public func definition() -> ModuleDefinition {
    Name("RaceActivity")

    // Throws when Live Activities are turned off for the app or the app isn't in the foreground.
    Function("start") { (theme: [String: Any], summary: [String: Any]) throws -> String in
      try Activity<RaceActivityAttributes>.request(attributes: decode(theme), content: activityContent(summary)).id
    }

    // false once the activity is gone: the user removed it, or it ended.
    Function("update") { (id: String, summary: [String: Any]) throws -> Bool in
      guard let activity = activeActivity(id) else { return false }
      let next = try activityContent(summary)
      Task { await activity.update(next) }
      return true
    }

    // With a final summary it stays on the Lock Screen (default policy); without one it goes at once.
    Function("end") { (id: String, summary: [String: Any]?) throws in
      guard let activity = activeActivity(id) else { return }
      let finalContent = try summary.map(activityContent)
      Task { await activity.end(finalContent, dismissalPolicy: finalContent == nil ? .immediate : .default) }
    }

    Function("endAll") {
      for activity in Activity<RaceActivityAttributes>.activities {
        Task { await activity.end(nil, dismissalPolicy: .immediate) }
      }
    }
  }
}

/// Function arguments can't be Decodable, so the JS objects come in as dictionaries and go through JSON.
private func decode<T: Decodable>(_ value: [String: Any]) throws -> T {
  try JSONDecoder().decode(T.self, from: JSONSerialization.data(withJSONObject: value))
}

private func activityContent(_ summary: [String: Any]) throws -> ActivityContent<RaceActivityAttributes.ContentState> {
  ActivityContent(state: try decode(summary), staleDate: nil)
}

private func activeActivity(_ id: String) -> Activity<RaceActivityAttributes>? {
  Activity<RaceActivityAttributes>.activities.first { $0.id == id && $0.activityState == .active }
}
