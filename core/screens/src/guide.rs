use super::*;
use crate::tour::*;

#[no_mangle]
pub extern "C" fn guide_intro(cx: Value) -> Value {
    let complete = cx.get("complete").visible();
    node!(cx.get("dialog"), {"close":cx.get("dismiss"), "variant":"guide-dialog"}, [
        node!("div", {"className":"guide-intro"}, [
            if complete && cx.get("motion").visible() {
                node!("div", {"className":"guide-confetti", "aria-hidden":"true"}, [
                    cx.each("pieces", |p| node!("i", {"key":p.get("index"), "style":p.get("style")}, []))
                ])
            } else { false.into() },
            node!("span", {"className":"guide-mark", "aria-hidden":"true"}, [
                if complete {node!(cx.get("check"), {}, [])} else {node!(cx.get("book"), {}, [])}
            ]),
            node!("h2", {"id":"dialog-title"}, [if complete {"Tour complete"} else {"Make yourself at home."}]),
            node!("p", {"className":"lead"}, [if complete {
                "Your notebook is ready. You can revisit the tour anytime in Account."
            } else {
                "Take a short tour of your reading room. Find a book, try your wishlist, and see where your reading days and notes live."
            }]),
            node!("button", {"className":"primary full", "onClick":cx.get("primary")}, [
                if complete {"Open my notebook"} else {"Take the tour"}
            ]),
            if complete {false.into()} else {
                node!("button", {"className":"quiet full", "onClick":cx.get("dismiss")}, ["Skip tour"])
            }
        ])
    ])
}

#[no_mangle]
pub extern "C" fn guide_prompt(cx: Value) -> Value {
    let step = cx.get("step").integer();
    let (title, prompt) = match step {
        LIBRARY => (
            "Open your library",
            "Tap Library to see the books you own and the ones you want to read.",
        ),
        DISCOVER => (
            "Find your next read",
            "Tap For you. As you read and rate books, your suggestions become more personal.",
        ),
        SAVE => (
            "Try your wishlist",
            "Tap the highlighted bookmark to save this book to your wishlist.",
        ),
        CLOSE => (
            "Back to your shelf",
            "Close For you to see where your wishlist lives.",
        ),
        WISHLIST => (
            "See your wishlist",
            "Tap Wishlist. Books you’ve saved to read later are collected here.",
        ),
        ACTIVITY => (
            "Visit your reading log",
            "Tap Activity to find your calendar. Each day you log counts toward your weekly goal.",
        ),
        NOTEBOOK => (
            "Open your notebook",
            "Tap Notebook to find your notes, page references and photographed passages.",
        ),
        _ => return false.into(),
    };
    node!("div", {"className":"guide-layer", "popover":"manual", "ref":cx.get("layerRef")}, [
        cx.when("target", |target| node!("#fragment", {}, [
            node!("div", {"className":"guide-ring", "aria-hidden":"true", "style":target.get("ring")}, []),
            target.each("shields", |s| node!("div", {
                "className":"guide-shield", "aria-hidden":"true", "key":s.get("id"), "style":s.get("style")
            }, []))
        ])),
        node!("aside", {"className":"guide-card", "ref":cx.get("cardRef"), "style":cx.get("position"),
            "aria-label":"Reader tour"}, [
            node!("div", {"className":"guide-progress"}, [
                node!("span", {}, ["Reader tour"]),
                node!("span", {}, [((step-1) as i32), " of 7"])
            ]),
            node!("div", {"aria-live":"polite", "aria-atomic":"true"}, [
                node!("h2", {}, [title]),
                node!("p", {"id":"guide-instruction"}, [if step==SAVE && !cx.get("target").visible() {
                    "There are no available picks to save here. Continue to explore your shelf."
                } else {prompt}])
            ]),
            node!("div", {"className":"guide-actions"}, [
                node!("button", {"onClick":cx.get("dismiss")}, ["Skip tour"]),
                if step==SAVE {node!("button", {"onClick":cx.get("pass")}, ["Continue without saving"])} else {false.into()}
            ])
        ])
    ])
}
