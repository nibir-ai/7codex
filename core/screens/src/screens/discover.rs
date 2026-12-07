use super::*;

fn picks_group(cx: Value, list: &'static str, title: &'static str, can_save: bool) -> Value {
    node!("section", {"className": "discovery-group", "aria-label": title}, [
        node!("h3", {}, [title]),
        node!("div", {"className": "discover-books"}, [
            cx.each(list, |row| {
                let book = row.get("book");
                node!("div", {"className": "discovery-row", "key": book.get("isbn")}, [
                    node!("button", {"className": "discover-book", "data-pick": book.get("isbn"), "onClick": row.get("open")}, [
                        node!("span", {"className": "thumb", "aria-hidden": "true"}, [
                            node!(cx.get("cover"), {"book": book, "lazy": true}, [])
                        ]),
                        node!("span", {}, [
                            node!("strong", {}, [book.get("title")]),
                            node!("small", {}, [row.get("caption")]),
                            row.when("match", |score| node!("small", {"className": "match-caption"}, [
                                node!("b", {"style": row.get("matchStyle")}, [score.get("percent"), "%"]),
                                " taste match · ", score.get("reason")
                            ]))
                        ])
                    ]),
                    if can_save {
                        node!("button", {
                            "className": "wishlist-pick", "disabled": cx.get("saving"), "onClick": row.get("save"),
                            "aria-label": row.get("saveLabel"), "title": "Add to wishlist"
                        }, [if row.get("saving").visible() {
                            node!(cx.get("spinner"), {"className": "spin"}, [])
                        } else {
                            node!(cx.get("bookmark"), {}, [])
                        }])
                    } else { false.into() }
                ])
            })
        ])
    ])
}

#[no_mangle]
pub extern "C" fn discovery(cx: Value) -> Value {
    let count = cx.get("readCount").integer();
    let remaining = cx.get("minimum").integer().saturating_sub(count);
    let online = cx.get("online").visible();
    let busy = cx.get("busy").visible();
    node!("div", {"className": "private-discovery", "ref": cx.get("body")}, [
        node!("h2", {"id": "dialog-title"}, ["For you"]),
        node!("p", {"className": "lead"}, [
            if remaining == 0 {
                node!("#fragment", {}, ["Based on ", count as i32, " books you’ve read, logged or rated. Your taste profile stays on this device."])
            } else if count == 0 {
                "Read, log or rate three different books to unlock personal taste matches.".into()
            } else {
                node!("#fragment", {}, ["Read, log or rate ", remaining as i32,
                    if remaining == 1 { " more book" } else { " more books" }, " to unlock personal taste matches."])
            }
        ]),
        node!("div", {"role": "status", "className": "discovery-feedback"}, [cx.get("feedback")]),
        if cx.get("hasShelf").visible() { picks_group(cx, "shelf", "On your shelf", false) } else { false.into() },
        if cx.get("hasPicks").visible() {
            picks_group(cx, "picks", if remaining > 0 { "Explore books" } else { "Books to discover" }, true)
        } else {
            node!("p", {"className": "notice"}, ["You’ve shelved all the books currently available to discover."])
        },
        if cx.get("hasMore").visible() {
            node!("button", {"className": "secondary full", "onClick": cx.get("more")}, ["Show more books"])
        } else { false.into() },
        if !online || cx.get("notice").visible() {
            node!("p", {"className": "notice", "role": "status"}, [if online { cx.get("notice") } else {
                "You’re offline. Showing books available on this device.".into()
            }])
        } else { false.into() },
        node!("button", {"className": "quiet full", "disabled": busy || !online, "onClick": cx.get("refresh")}, [
            if busy { node!(cx.get("spinner"), {"className": "spin"}, []) } else { false.into() },
            if busy { "Refreshing catalog…" } else { "Refresh available books" }
        ])
    ])
}
