import ActivityKit
import SwiftUI
import WidgetKit

/// The race on the Lock Screen and in the Dynamic Island. No widgetURL: tapping it brings the app back
/// where the user left it (the live screen or one opened from it), while a URL to the live screen would
/// push a second copy of it when another screen is on top.
@main
struct RaceActivityWidget: Widget {
  var body: some WidgetConfiguration {
    ActivityConfiguration(for: RaceActivityAttributes.self) { context in
      Banner(theme: context.attributes, race: context.state)
        .activityBackgroundTint(Color(hex: context.attributes.background))
        .environment(\.colorScheme, .dark)
    } dynamicIsland: { context in
      let theme = context.attributes
      let race = context.state
      return DynamicIsland {
        DynamicIslandExpandedRegion(.leading) {
          LapText(race: race)
            .foregroundStyle(theme.textColor)
            .padding(.leading, 8)
        }
        DynamicIslandExpandedRegion(.trailing) {
          if let flagShort = race.flagShort {
            Text(flagShort)
              .font(.subheadline)
              .bold()
              .foregroundStyle(theme.flagColor(race))
              .padding(.trailing, 8)
          }
        }
        DynamicIslandExpandedRegion(.bottom) {
          // The expanded island's rounded corners clip content that runs to the edge of its regions.
          VStack(spacing: 6) {
            LapProgress(theme: theme, race: race)
            Rows(theme: theme, race: race)
          }
          .padding(.horizontal, 8)
        }
      } compactLeading: {
        PositionText(theme: theme, race: race)
      } compactTrailing: {
        if let flagShort = race.flagShort {
          Text(flagShort)
            .bold()
            .foregroundStyle(theme.flagColor(race))
        } else {
          Text(race.driver.code)
            .foregroundStyle(theme.textColor)
        }
      } minimal: {
        PositionText(theme: theme, race: race)
      }
    }
  }
}

private struct Banner: View {
  let theme: RaceActivityAttributes
  let race: RaceActivityAttributes.ContentState

  var body: some View {
    VStack(spacing: 8) {
      // One line, so the banner keeps its height whatever the flag: the meeting truncates, the flag and lap don't.
      HStack(spacing: 8) {
        Text(race.meeting)
          .font(.headline)
          .foregroundStyle(theme.textColor)
          .lineLimit(1)
        Spacer()
        if let flagLabel = race.flagLabel {
          Text(flagLabel)
            .font(.subheadline)
            .fontWeight(.semibold)
            .foregroundStyle(theme.flagColor(race))
            .fixedSize()
        }
        LapText(race: race)
          .foregroundStyle(theme.secondaryTextColor)
          .fixedSize()
      }
      LapProgress(theme: theme, race: race)
      Rows(theme: theme, race: race)
    }
    .padding(16)
  }
}

/// The followed driver's position, in the compact and minimal Dynamic Island.
private struct PositionText: View {
  let theme: RaceActivityAttributes
  let race: RaceActivityAttributes.ContentState

  var body: some View {
    Text(race.driver.position)
      .bold()
      .foregroundStyle(theme.textColor)
  }
}

private struct LapText: View {
  let race: RaceActivityAttributes.ContentState

  var body: some View {
    Text("Lap \(race.lap)/\(race.totalLaps)")
      .font(.subheadline)
      .monospacedDigit()
  }
}

private struct LapProgress: View {
  let theme: RaceActivityAttributes
  let race: RaceActivityAttributes.ContentState

  var body: some View {
    ProgressView(value: race.totalLaps > 0 ? Double(race.lap) / Double(race.totalLaps) : 0)
      .tint(Color(hex: theme.progress))
  }
}

/// The followed driver with the cars around them.
private struct Rows: View {
  let theme: RaceActivityAttributes
  let race: RaceActivityAttributes.ContentState

  var body: some View {
    ForEach(race.rows, id: \.code) { row in
      let followed = row.code == race.driver.code
      HStack(spacing: 8) {
        Text("\(row.position)")
          .monospacedDigit()
          .frame(width: 24, alignment: .trailing)
        RoundedRectangle(cornerRadius: 2)
          .fill(Color(hex: row.teamColor))
          .frame(width: 4, height: 14)
        Text(row.code)
          .fontWeight(followed ? .bold : .regular)
        Spacer()
        Text(row.interval)
          .monospacedDigit()
        if let tyre = row.tyre {
          Text(tyre.prefix(1))
            .bold()
            .foregroundStyle(Color(hex: theme.tyres[tyre] ?? theme.text))
            .frame(width: 16)
        }
      }
      .font(.subheadline)
      .foregroundStyle(followed ? theme.textColor : theme.secondaryTextColor)
    }
  }
}

extension RaceActivityAttributes {
  var textColor: Color { Color(hex: text) }
  var secondaryTextColor: Color { Color(hex: textSecondary) }

  func flagColor(_ race: ContentState) -> Color {
    Color(hex: flags[race.flag] ?? text)
  }
}

extension Color {
  /// "#RRGGBB", as the theme tokens and the feed's team colours are.
  init(hex: String) {
    let rgb = Int(hex.dropFirst(), radix: 16) ?? 0
    self.init(
      red: Double(rgb >> 16 & 0xFF) / 255,
      green: Double(rgb >> 8 & 0xFF) / 255,
      blue: Double(rgb & 0xFF) / 255
    )
  }
}
