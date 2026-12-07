use super::*;

#[no_mangle]
pub extern "C" fn reader_root(cx: Value) -> Value {
    node!(cx.get("motionConfig"), {"reducedMotion": cx.get("motionConfigReducedMotion")}, [
        cx.get("content"),
        cx.when("whenReaderFailure", |cx| (node!("div", {"className": "global-error", "role": "alert"}, [
            cx.get("readerFailure"),
            node!("button", {"aria-label": "Dismiss error", "onClick": cx.get("readerClearFailure")}, [node!(cx.get("x"), {}, [])])
        ])).into()),
        cx.when("whenToast", |cx| (node!("div", {"key": cx.get("toast"), "role": "status", "className": "toast"}, [
            node!("span", {}, [node!(cx.get("check"), {"size": 14}, [])]),
            cx.get("toast"),
            node!("button", {"aria-label": "Dismiss message", "onClick": cx.get("dismissMessageOnClick")}, [node!(cx.get("x"), {"size": 14}, [])])
        ])).into())
    ])
}

#[no_mangle]
pub extern "C" fn reader_loading(cx: Value) -> Value {
    node!("div", {"className": "boot"}, [node!(cx.get("brand"), {}, [])])
}

#[no_mangle]
pub extern "C" fn reader_setup(cx: Value) -> Value {
    node!(cx.get("onboarding"), {
    "returning": cx.get("onboardingReturning"),
    "recovery": cx.get("readerRecovery"),
    "replay": cx.get("tour"),
    "prefs": cx.get("prefs"),
    "update": cx.get("updateSetup"),
    "deviceDone": cx.get("readerDeviceDone"),
    "finishReplay": cx.get("onboardingFinishReplay"),
    "onBackRef": cx.get("onboardingOnBackRef")
}, [])
}

#[no_mangle]
pub extern "C" fn reader_workspace(cx: Value) -> Value {
    node!("div", {"className": "app-shell"}, [
        node!("aside", {"className": "rail"}, [
            node!("button", {"className": "brand-home", "aria-label": "7codex home", "onClick": cx.get("brandHomeOnClick")}, [node!(cx.get("brand"), {}, [])]),
            node!("nav", {"aria-label": "Workspace"}, [
                cx.each("rowsRoutesFilterRRIdAccount", |cx| (node!("button", {
                    "key": cx.get("rId"),
                    "data-guide-nav": cx.get("rId"),
                    "aria-current": cx.get("buttonAriaCurrent"),
                    "onClick": cx.get("buttonOnClick")
                }, [
                    cx.when("whenPageRId", |cx| (node!(cx.get("motionSpan"), {"className": "rail-cursor", "layoutId": "rail-cursor", "transition": cx.get("spring")}, [])).into()),
                    node!(cx.get("rIcon"), {}, []),
                    node!("span", {}, [cx.get("rLabel")]),
                    cx.when("whenRIdLibrary", |cx| (node!("small", {}, [cx.get("booksLength")])).into())
                ])).into())
            ]),
            node!("div", {"className": "rail-end"}, [
                node!("button", {
                    "className": "rail-account",
                    "onClick": cx.get("railAccountOnClick"),
                    "aria-label": "Open account",
                    "aria-current": cx.get("railAccountAriaCurrent")
                }, [
                    node!("span", {"className": "avatar"}, [cx.get("avatarText")]),
                    node!("span", {}, [
                        node!("b", {}, [cx.get("aName")]),
                        node!("small", {}, ["Account"])
                    ])
                ])
            ])
        ]),
        node!("main", {"className": "workspace"}, [
            node!("header", {"className": "topbar"}, [
                node!("button", {"className": "phone-brand", "aria-label": "7codex home", "onClick": cx.get("brandHomeOnClick")}, [node!(cx.get("brand"), {}, [])]),
                node!("span", {"className": "date-line"}, [node!(cx.get("calendarDays"), {}, []), cx.get("dateLineText")]),
                node!("div", {"className": "top-actions"}, [
                    node!("button", {
                        "className": "search-trigger",
                        "aria-label": "Search books",
                        "onClick": cx.get("searchTriggerOnClick")
                    }, [
                        node!(cx.get("search"), {}, []),
                        node!("span", {}, ["Find a book"]),
                        node!("kbd", {}, ["⌘ / Ctrl K"])
                    ]),
                    node!("button", {"className": "primary scan-button", "onClick": cx.get("primaryScanButtonOnClick")}, [node!(cx.get("scanLine"), {}, []), "Scan ISBN"])
                ])
            ]),
            node!("div", {"className": "workspace-body"}, [
                node!(cx.get("animatePresence"), {"mode": "wait", "initial": false}, [
                    node!(cx.get("motionDiv"), {
                        "key": cx.get("page"),
                        "className": "page",
                        "initial": cx.get("pageInitial"),
                        "animate": cx.get("pageAnimate"),
                        "exit": cx.get("pageExit"),
                        "transition": cx.get("pageTransition")
                    }, [
                        node!("header", {"className": "page-title"}, [
                            node!("h1", {}, [cx.get("activeLabel"), node!("span", {}, ["."])]),
                            cx.when("whenPageRoom", |cx| (node!("span", {"className": "week-number"}, [cx.get("weekNumberText")])).into()),
                            cx.when("whenPageLibrary", |cx| (node!("button", {"className": "quiet for-you-link", "onClick": cx.get("quietForYouLinkOnClick")}, ["For you"])).into()),
                            cx.when("whenPageNotebookBooksLength0", |cx| (node!("button", {"className": "secondary", "onClick": cx.get("newNote")}, [node!(cx.get("plus"), {}, []), "New note"])).into()),
                            cx.when("whenPageActivity", |cx| (node!("button", {"className": "secondary", "onClick": cx.get("secondaryOnClick")}, [node!(cx.get("plus"), {}, []), "Log reading"])).into())
                        ]),
                        cx.when("whenPageRoom2", |cx| (node!(cx.get("desk"), {
                            "library": cx.get("l"),
                            "now": cx.get("now"),
                            "prefs": cx.get("prefs"),
                            "open": cx.get("book"),
                            "scan": cx.get("deskScan"),
                            "browse": cx.get("deskBrowse"),
                            "log": cx.get("deskLog"),
                            "shelf": cx.get("showShelf"),
                            "quickLog": cx.get("deskQuickLog"),
                            "selected": cx.get("deskSelected"),
                            "choose": cx.get("deskChoose"),
                            "updatePage": cx.get("deskUpdatePage"),
                            "acquire": cx.get("acquire")
                        }, [])).into()),
                        cx.when("whenPageLibrary2", |cx| (node!("#fragment", {}, [
                            cx.when("whenBooksLength0", |cx| (node!("label", {"className": "shelf-search"}, [
                                node!(cx.get("search"), {}, []),
                                node!("input", {
                                    "type": "search",
                                    "aria-label": "Search your library",
                                    "placeholder": "Search title, author or ISBN",
                                    "value": cx.get("shelfQuery"),
                                    "onChange": cx.get("searchYourLibraryOnChange")
                                }, [])
                            ])).into()),
                            node!("div", {"className": "toolbar"}, [
                                node!("div", {"className": "filters", "role": "group", "aria-label": "Filter library"}, [
                                    cx.each("rowsFilters", |cx| (node!("button", {
                                        "key": cx.get("f"),
                                        "data-guide-filter": cx.get("f"),
                                        "aria-pressed": cx.get("buttonAriaPressed"),
                                        "onClick": cx.get("buttonOnClick")
                                    }, [
                                        cx.when("whenFFilter", |cx| (node!(cx.get("motionI"), {"layoutId": "shelf-filter", "transition": cx.get("spring")}, [])).into()),
                                        node!("span", {}, [cx.get("f")])
                                    ])).into())
                                ]),
                                node!(cx.get("shelfOrder"), {"value": cx.get("sort"), "wishlist": cx.get("shelfOrderWishlist"), "change": cx.get("sort2")}, [])
                            ]),
                            cx.choice("ifMatchesLength", |cx| (node!("div", {"className": "book-grid"}, [
                                cx.each("rowsMatches", |cx| (node!("div", {"className": "shelf-edition", "key": cx.get("bIsbn")}, [
                                    node!(cx.get("bookCard"), {"book": cx.get("b"), "entry": cx.get("b"), "open": cx.get("bookCardOpen")}, []),
                                    cx.when("whenFilterWishlist", |cx| (node!("button", {
                                        "className": "acquire-book",
                                        "disabled": cx.get("acquireBookDisabled"),
                                        "aria-label": cx.get("acquireBookAriaLabel"),
                                        "onClick": cx.get("acquireBookOnClick")
                                    }, [
                                        node!(cx.get("check"), {"size": 14}, []),
                                        cx.get("acquireBookText")
                                    ])).into())
                                ])).into())
                            ])).into(), |cx| (node!(cx.get("empty"), {"icon": node!(cx.get("libraryBig"), {}, []), "heading": cx.get("emptyHeading")}, [
                                cx.choice("ifShelfTerm", |cx| (node!("button", {"className": "quiet", "onClick": cx.get("quietOnClick")}, ["Clear search"])).into(), |cx| (cx.get("emptyText")).into()),
                                node!("span", {"className": "empty-actions"}, [
                                    node!("button", {"className": "secondary", "onClick": cx.get("secondaryOnClick")}, [node!(cx.get("search"), {}, []), "Find a book"])
                                ])
                            ])).into())
                        ])).into()),
                        cx.when("whenPageActivity2", |cx| (node!(cx.get("activity"), {"library": cx.get("l"), "now": cx.get("now"), "log": cx.get("activityLog")}, [])).into()),
                        cx.when("whenPageNotebookNotesLength0", |cx| (node!("label", {"className": "shelf-search"}, [
                            node!(cx.get("search"), {}, []),
                            node!("input", {
                                "type": "search",
                                "aria-label": "Search notebook",
                                "placeholder": "Search notes, titles or authors",
                                "value": cx.get("noteQuery"),
                                "onChange": cx.get("searchNotebookOnChange")
                            }, [])
                        ])).into()),
                        cx.when("whenPageNotebook", |cx| (cx.choice("ifNoteMatchesLength", |cx| (node!("div", {"className": "notes-grid"}, [
                            cx.each("rowsNoteMatches", |cx| (cx.when("whenB", |cx| (node!("button", {
                                "className": "notebook-note panel",
                                "key": cx.get("nId"),
                                "onClick": cx.get("notebookNotePanelOnClick")
                            }, [
                                node!("small", {}, [node!(cx.get("bookOpen"), {}, []), cx.get("bTitle")]),
                                cx.when("whenNPhoto", |cx| (node!("img", {"src": cx.get("nPhoto"), "alt": "Saved book page"}, [])).into()),
                                cx.when("whenNText", |cx| (node!("p", {}, [cx.get("nText")])).into()),
                                cx.when("whenNPage", |cx| (node!("span", {"className": "note-page"}, ["Page ", cx.get("nPage")])).into()),
                                node!("time", {}, [cx.get("timeText")])
                            ])).into())).into())
                        ])).into(), |cx| (node!(cx.get("empty"), {"icon": node!(cx.get("notebookPen"), {}, []), "heading": cx.get("emptyHeading")}, [
                            cx.choice("ifNoteTerm", |cx| (node!("button", {"className": "quiet", "onClick": cx.get("quietOnClick")}, ["Clear search"])).into(), |cx| (cx.get("emptyText")).into()),
                            node!("span", {"className": "empty-actions"}, [
                                node!("button", {"className": "secondary", "onClick": cx.get("secondaryOnClick")}, ["Open library "])
                            ])
                        ])).into())).into()),
                        cx.when("whenPageAccount", |cx| (node!(cx.get("accountPage"), {
                            "requestDelete": cx.get("deleteIntent"),
                            "consumeDelete": cx.get("accountPageConsumeDelete"),
                            "account": cx.get("a"),
                            "change": cx.get("readerChange"),
                            "refresh": cx.get("readerRefresh"),
                            "syncing": cx.get("readerSyncing"),
                            "syncError": cx.get("readerSyncError"),
                            "logout": cx.get("accountPageLogout"),
                            "updatedLocal": cx.get("readerSetAccount"),
                            "tour": cx.get("accountPageTour"),
                            "replayGuide": cx.get("replayGuide"),
                            "tell": cx.get("notify")
                        }, [])).into())
                    ])
                ])
            ])
        ]),
        node!("nav", {"className": "dock", "aria-label": "Mobile navigation"}, [
            cx.each("rowsRoutes", |cx| (node!("button", {
                "key": cx.get("rId"),
                "data-guide-nav": cx.get("rId"),
                "aria-label": cx.get("rLabel"),
                "aria-current": cx.get("buttonAriaCurrent"),
                "onClick": cx.get("buttonOnClick")
            }, [
                cx.when("whenPageRId", |cx| (node!(cx.get("motionI"), {"className": "dock-pill", "layoutId": "dock-pill", "transition": cx.get("spring")}, [])).into()),
                node!(cx.get("rIcon"), {}, []),
                node!("span", {"className": cx.get("spanClassName")}, [cx.get("rShort")])
            ])).into())
        ]),
        cx.when("whenModal", |cx| (node!(cx.get("dialog"), {
            "close": cx.get("close"),
            "key": cx.get("modalKind"),
            "wide": cx.get("dialogWide"),
            "variant": cx.get("dialogVariant")
        }, [
            cx.when("whenModalKindScan", |cx| (node!(cx.get("scanner"), {
                "books": cx.get("books"),
                "initialIsbn": cx.get("modalInitialIsbn"),
                "onBook": cx.get("scannerOnBook"),
                "onClose": cx.get("close")
            }, [])).into()),
            cx.when("whenModalKindBookModalFrom", |cx| (node!("button", {"className": "back-results", "onClick": cx.get("close")}, [cx.get("backResultsText")])).into()),
            cx.when("whenModalKindDiscover", |cx| (node!(cx.get("discover"), {
                "library": cx.get("l"),
                "taste": cx.get("taste"),
                "cache": cx.get("searchCache"),
                "view": cx.get("modalView"),
                "open": cx.get("discoverOpen"),
                "wishlist": cx.get("wishlistPick")
            }, [])).into()),
            cx.when("whenModalKindBook", |cx| (node!(cx.get("bookForm"), {
                "key": cx.get("modalBookIsbn"),
                "match": cx.get("bookFormMatch"),
                "book": cx.get("modalBook"),
                "entry": cx.get("bookFormEntry"),
                "notes": cx.get("bookFormNotes"),
                "initialNotes": cx.get("bookFormInitialNotes"),
                "noteId": cx.get("modalNoteId"),
                "drafts": cx.get("drafts"),
                "save": cx.get("bookFormSave"),
                "addNote": cx.get("saveNote"),
                "removeNote": cx.get("removeNote"),
                "remove": cx.get("bookFormRemove")
            }, [])).into()),
            cx.when("whenModalKindLog", |cx| (node!(cx.get("logBook"), {
                "day": cx.get("modalDay"),
                "preselected": cx.get("modalIsbn"),
                "library": cx.get("l"),
                "choosing": cx.get("logBookChoosing"),
                "choose": cx.get("logBookChoose"),
                "scan": cx.get("logBookScan"),
                "commit": cx.get("logBookCommit")
            }, [])).into()),
            cx.when("whenModalKindSearch", |cx| (node!(cx.get("findBooks"), {
                "books": cx.get("books"),
                "query": cx.get("search"),
                "setQuery": cx.get("q"),
                "cache": cx.get("searchCache"),
                "view": cx.get("searchViewCurrent"),
                "pick": cx.get("findBooksPick"),
                "scan": cx.get("findBooksScan")
            }, [])).into()),
            cx.when("whenModalKindBookmark", |cx| (node!(cx.get("bookmarkEditor"), {"book": cx.get("modalBook"), "save": cx.get("bookmarkEditorSave")}, [])).into()),
            cx.when("whenModalKindPick", |cx| (node!(cx.get("bookPicker"), {
                "heading": cx.get("bookPickerHeading"),
                "books": cx.get("bookPickerBooks"),
                "pick": cx.get("bookPickerPick")
            }, [])).into())
        ])).into()),
        cx.when("readerTour", |tour| node!(tour.get("component"), {
            "step":tour.get("step"), "send":tour.get("send"), "motion":tour.get("motion")
        }, []))
    ])
}
