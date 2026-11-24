/// Global configuration struct containing all geometric and timing constants
/// for the SlimBar desktop hot-edge prototype.
#[derive(Debug, Clone, Copy)]
pub struct BarConfig {
    /// Width of the floating bar in logical pixels
    pub window_width: i32,
    /// Height of the floating bar in logical pixels
    pub window_height: i32,
    /// Width of the central hot-edge trigger zone in logical pixels (400 px)
    pub trigger_width: i32,
    /// Height of the hot-edge trigger zone at top edge in logical pixels (2 px)
    pub trigger_height: i32,
    /// Required cursor dwell time within trigger zone before showing (200 ms)
    pub dwell_time_ms: u64,
    /// Delay before closing after cursor leaves the bar rectangle (400 ms)
    pub leave_delay_ms: u64,
    /// Cursor polling interval in milliseconds (~60 ms)
    pub poll_interval_ms: u64,
}

pub const CONFIG: BarConfig = BarConfig {
    window_width: 380,
    window_height: 80,
    trigger_width: 400,
    trigger_height: 2,
    dwell_time_ms: 200,
    leave_delay_ms: 400,
    poll_interval_ms: 60,
};
