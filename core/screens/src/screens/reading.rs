use super::*;

#[no_mangle]
pub extern "C" fn reading_week_card(cx: Value) -> Value {
    node!("section", {"className": "week-card panel"}, [
        node!("header", {}, [
            node!("span", {"className": "section-label"}, [node!(cx.get("target"), {"size": 16}, []), "Weekly goal"]),
            node!("div", {"className": "week-nav"}, [
                node!("button", {
                    "className": "round small",
                    "aria-label": "Previous week",
                    "onClick": cx.get("roundSmallOnClick")
                }, ["Prev"]),
                node!("button", {
                    "className": "round small",
                    "disabled": cx.get("roundSmallDisabled"),
                    "aria-label": "Next week",
                    "onClick": cx.get("roundSmallOnClick2")
                }, ["Next"])
            ])
        ]),
        node!("div", {"className": "week-summary"}, [
            node!("div", {"className": "week-figure"}, [
                node!(cx.get("motionB"), {
                    "key": cx.get("motionBKey"),
                    "initial": cx.get("motionBInitial"),
                    "animate": cx.get("motionBAnimate")
                }, [cx.get("count")]),
                node!("span", {}, [" / ", cx.get("prefsGoal")]),
                node!("small", {}, ["reading days"])
            ]),
            node!(cx.get("dial"), {
                "value": cx.get("count"),
                "max": cx.get("prefsGoal"),
                "accent": cx.get("dialAccent"),
                "reduce": cx.get("dialReduce")
            }, [])
        ]),
        node!("div", {"className": "week-pills", "key": cx.get("offset")}, [
            cx.each("rowsDays", |cx| (node!("button", {
                "key": cx.get("day"),
                "disabled": cx.get("buttonDisabled"),
                "aria-label": cx.get("buttonAriaLabel"),
                "title": cx.get("day"),
                "className": cx.get("buttonClassName"),
                "onClick": cx.get("buttonOnClick")
            }, [
                node!("span", {}, [cx.get("spanText")]),
                node!("i", {}, [
                    cx.choice("ifDone", |cx| (node!(cx.get("check"), {"size": 15}, [])).into(), |cx| (cx.get("iText")).into())
                ])
            ])).into())
        ]),
        node!("footer", {}, [
            node!(cx.get("flame"), {"size": 15}, []),
            node!("strong", {}, [cx.get("strongText"), " day streak"]),
            node!("span", {}, [cx.get("spanText"), " – ", cx.get("spanText2")])
        ])
    ])
}

#[no_mangle]
pub extern "C" fn reading_scan_glyph(cx: Value) -> Value {
    node!("div", {"className": "scan-sculpt", "aria-hidden": "true"}, [
        node!("i", {}, []),
        node!("i", {}, []),
        node!("i", {}, []),
        node!("div", {"className": "scan-plate"}, [
            node!("div", {"className": "mini-code"}, []),
            node!(cx.get("scanLine"), {}, [])
        ])
    ])
}

#[no_mangle]
pub extern "C" fn reading_desk(cx: Value) -> Value {
    node!(
        "#fragment",
        {},
        [
            node!("div", {"className": "desk-grid"}, [
                node!("section", {"className": cx.get("sectionClassName")}, [
                    node!("div", {"className": "current-figure"}, [
                        cx.choice("ifFeatured", |cx| (node!("button", {
                            "className": "spot-cover open-cover",
                            "aria-label": "Book details",
                            "onClick": cx.get("spotCoverOpenCoverOnClick")
                        }, [node!(cx.get("cover"), {"book": cx.get("featured")}, [])])).into(), |cx| (node!(cx.get("scanGlyph"), {}, [])).into())
                    ]),
                    node!("div", {"className": "current-info"}, [
                        node!("div", {"className": "current-context"}, [
                            node!("span", {"className": "section-label"}, [
                                node!("span", {"className": "signal-dot"}, []),
                                cx.get("context")
                            ]),
                            cx.when("whenQueueLength1", |cx| (node!("button", {
                                "className": "switch-reading",
                                "aria-label": "Switch book",
                                "title": "Switch book",
                                "onClick": cx.get("choose")
                            }, ["Switch"])).into())
                        ]),
                        node!("h2", {}, [
                            cx.choice("ifFeatured2", |cx| (node!("button", {"className": "title-button", "onClick": cx.get("titleButtonOnClick")}, [cx.get("featuredTitle")])).into(), |_cx| ("Add your first book.").into())
                        ]),
                        node!("p", {}, [cx.get("pText")]),
                        cx.when("whenActiveWishReason", |cx| (node!("blockquote", {"className": "wish-reason"}, [cx.get("wishReason")])).into()),
                        cx.when("whenActiveCurrentPage", |cx| (node!("div", {"className": "desk-bookmark"}, [
                            node!("span", {}, ["Page ", cx.get("activeCurrentPage"), cx.get("spanText")]),
                            cx.when("whenActiveTotalPages", |cx| (node!("progress", {
                                "aria-label": "Reading progress",
                                "max": cx.get("activeTotalPages"),
                                "value": cx.get("activeCurrentPage")
                            }, [])).into())
                        ])).into()),
                        cx.when("whenError", |cx| (node!("p", {"className": "notice error", "role": "alert"}, [cx.get("error")])).into()),
                        node!("div", {"className": "book-actions"}, [
                            cx.choice("ifActive", |cx| (node!("#fragment", {}, [
                                node!("button", {"className": "primary", "onClick": cx.get("primaryOnClick")}, [node!(cx.get("bookmark"), {}, []), "Update page"]),
                                node!("button", {
                                    "className": "text-button",
                                    "disabled": cx.get("saving"),
                                    "onClick": cx.get("textButtonOnClick")
                                }, [node!(cx.get("check"), {}, []), cx.get("textButtonText")])
                            ])).into(), |cx| (cx.choice("ifWish", |cx| (node!("#fragment", {}, [
                                node!("button", {"className": "primary", "disabled": cx.get("saving"), "onClick": cx.get("primaryOnClick")}, [node!(cx.get("bookCheck"), {}, []), "Mark as owned"]),
                                node!("button", {"className": "text-button", "onClick": cx.get("textButtonOnClick")}, ["Wishlist "])
                            ])).into(), |cx| (cx.choice("ifFinished", |cx| (node!("#fragment", {}, [
                                node!("button", {"className": "primary", "onClick": cx.get("primaryOnClick")}, [node!(cx.get("notebookPen"), {}, []), "Open notes"]),
                                node!("button", {"className": "text-button", "onClick": cx.get("browse")}, ["Find a book "])
                            ])).into(), |cx| (node!("#fragment", {}, [
                                node!("button", {"className": "primary", "onClick": cx.get("scan")}, [node!(cx.get("scanLine"), {}, []), cx.get("primaryText")]),
                                node!("button", {"className": "text-button", "onClick": cx.get("browse")}, ["Browse catalog "])
                            ])).into())).into())).into())
                        ])
                    ])
                ]),
                node!(cx.get("weekCard"), {
                    "library": cx.get("library"),
                    "now": cx.get("now"),
                    "prefs": cx.get("prefs"),
                    "log": cx.get("log")
                }, [])
            ]),
            node!("section", {"className": "shelves"}, [
                node!("div", {"className": "section-head"}, [
                    node!("h2", {}, ["Your shelves"]),
                    node!("button", {"className": "quiet", "onClick": cx.get("quietOnClick")}, ["View library "])
                ]),
                node!("div", {"className": "shelf-stacks"}, [
                    cx.each("rowsOwnedWishlistFinishedAsConst", |cx| (node!("button", {
                        "key": cx.get("name"),
                        "className": cx.get("buttonClassName"),
                        "onClick": cx.get("buttonOnClick")
                    }, [
                        node!("div", {"className": "stack-art", "aria-hidden": "true"}, [
                            cx.each("rows01234", |cx| (node!("i", {"key": cx.get("n"), "style": cx.get("iStyle")}, [])).into())
                        ]),
                        node!("div", {}, [
                            node!("b", {}, [cx.get("name")]),
                            node!("small", {}, [cx.get("booksLength"), " ", cx.get("smallText")])
                        ])
                    ])).into())
                ])
            ])
        ]
    )
}

#[no_mangle]
pub extern "C" fn reading_activity(cx: Value) -> Value {
    node!(
        "#fragment",
        {},
        [
            node!("div", {"className": "stats"}, [
                cx.each("rowsStreakLibraryActivityTodayCurrentStreak", |cx| (node!("div", {"className": "panel", "key": cx.get("k")}, [node!("span", {}, [cx.get("k")]), node!("b", {}, [cx.get("v")])])).into())
            ]),
            node!("div", {"className": "activity-layout"}, [
                node!("section", {"className": "panel calendar"}, [
                    node!("header", {}, [
                        node!("h2", {}, [cx.get("h2Text")]),
                        node!("div", {"className": "week-nav"}, [
                            node!("button", {
                                "className": "round small",
                                "aria-label": "Previous month",
                                "onClick": cx.get("roundSmallOnClick")
                            }, ["Prev"]),
                            node!("button", {
                                "className": "round small",
                                "aria-label": "Next month",
                                "disabled": cx.get("roundSmallDisabled"),
                                "onClick": cx.get("roundSmallOnClick2")
                            }, ["Next"])
                        ])
                    ]),
                    node!("div", {"className": "month-grid", "key": cx.get("month")}, [
                        cx.each("rowsMTWTFS", |cx| (node!("small", {"key": cx.get("i")}, [cx.get("s")])).into()),
                        cx.each("rowsCells", |cx| (node!("button", {
                            "className": cx.get("buttonClassName"),
                            "key": cx.get("day"),
                            "style": cx.get("buttonStyle"),
                            "disabled": cx.get("buttonDisabled"),
                            "aria-label": cx.get("day"),
                            "onClick": cx.get("buttonOnClick")
                        }, [cx.get("buttonText")])).into())
                    ])
                ]),
                node!("section", {"className": "panel reading-history"}, [
                    node!("h2", {}, ["Reading log"]),
                    cx.choice("ifHistoryLength", |cx| (cx.each("rowsHistorySlice015", |cx| (node!("button", {"key": cx.get("d"), "onClick": cx.get("buttonOnClick")}, [
                        node!("span", {"className": "history-dot"}, []),
                        node!("span", {}, [
                            node!("b", {}, [cx.get("bText")]),
                            node!("small", {}, [cx.get("smallText")])
                        ])
                    ])).into())).into(), |_cx| (node!("p", {}, ["Days you log will appear here. Select a date to record a book."])).into())
                ])
            ])
        ]
    )
}
