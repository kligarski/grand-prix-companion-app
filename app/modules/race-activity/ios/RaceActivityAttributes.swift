import ActivityKit

/// The race Live Activity's data. Identical copies live in the app (modules/race-activity/ios) and the widget
/// extension (targets/RaceActivityWidget): ActivityKit matches them by type name and decodes the same JSON,
/// so change both together.
struct RaceActivityAttributes: ActivityAttributes {
  /// ContentState is RaceSummary (src/api/raceSummary.ts).
  struct ContentState: Codable, Hashable {
    struct Driver: Codable, Hashable {
      var code: String
      var position: String
    }

    struct Row: Codable, Hashable {
      var position: Int
      var code: String
      var teamColor: String
      var interval: String
      var tyre: String?
    }

    var meeting: String
    var lap: Int
    var totalLaps: Int
    var flag: String
    var flagLabel: String?
    var flagShort: String?
    var driver: Driver
    var rows: [Row]
  }

  /// The attributes are RaceActivityTheme (modules/race-activity/index.ts): "#RRGGBB" theme colours from
  /// src/theme/colors.ts, fixed while the activity runs.
  var background: String
  var text: String
  var textSecondary: String
  var progress: String
  /// By ContentState.flag.
  var flags: [String: String]
  /// By Row.tyre.
  var tyres: [String: String]
}
