// Stable identifiers used by the event adapter and local installation checkpoint.
pub(super) const HIDDEN: u32 = 0;
pub(super) const WELCOME: u32 = 1;
pub(super) const LIBRARY: u32 = 2;
pub(super) const DISCOVER: u32 = 3;
pub(super) const SAVE: u32 = 4;
pub(super) const CLOSE: u32 = 5;
pub(super) const WISHLIST: u32 = 6;
pub(super) const ACTIVITY: u32 = 7;
pub(super) const NOTEBOOK: u32 = 8;
pub(super) const CELEBRATE: u32 = 9;

#[no_mangle]
pub extern "C" fn guide_transition(step: u32, event: u32) -> u32 {
    match (step, event) {
        (_, 0) => HIDDEN,
        (_, 10) => WELCOME,
        (WELCOME, 1) => LIBRARY,
        (LIBRARY, 2) => DISCOVER,
        (DISCOVER, 3) => SAVE,
        (SAVE, 4 | 8) => CLOSE, // Saved successfully, or explicitly continued without saving.
        (SAVE, 5) => DISCOVER,  // The reader backed out of the discovery sheet.
        (CLOSE, 5) => WISHLIST,
        (WISHLIST, 6) => ACTIVITY,
        (ACTIVITY, 7) => NOTEBOOK,
        (NOTEBOOK, 9) => CELEBRATE,
        _ => step,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn only_the_requested_actions_reach_completion() {
        for save_or_pass in [4, 8] {
            let mut step = WELCOME;
            for (event, expected) in [
                (1, LIBRARY),
                (2, DISCOVER),
                (3, SAVE),
                (save_or_pass, CLOSE),
                (5, WISHLIST),
                (6, ACTIVITY),
                (7, NOTEBOOK),
                (9, CELEBRATE),
            ] {
                assert_eq!(guide_transition(step, 99), step);
                step = guide_transition(step, event);
                assert_eq!(step, expected);
            }
            assert_eq!(guide_transition(step, 0), HIDDEN);
        }
    }

    #[test]
    fn closing_discovery_early_can_retry_and_any_step_can_be_skipped_or_replayed() {
        assert_eq!(guide_transition(SAVE, 5), DISCOVER);
        assert_eq!(guide_transition(DISCOVER, 3), SAVE);
        for step in HIDDEN..=CELEBRATE {
            assert_eq!(guide_transition(step, 0), HIDDEN);
            assert_eq!(guide_transition(step, 10), WELCOME);
        }
    }
}
