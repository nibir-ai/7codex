use super::*;

#[no_mangle]
pub extern "C" fn onboarding_edition(cx: Value) -> Value {
    node!("div", {"className": "edition exhibit"}, [
        node!("div", {"className": "stage-grid"}, []),
        node!("div", {"className": "register tl"}, []),
        node!("div", {"className": "register tr"}, []),
        node!("div", {"className": "register bl"}, []),
        node!("div", {"className": "register br"}, []),
        node!("div", {"className": "exhibit-id"}, [
            node!("span", {"className": "signal-dot"}, []),
            " ISBN / 9780441172719"
        ]),
        node!("div", {
            "className": "book-scene",
            "onPointerMove": cx.get("bookSceneOnPointerMove"),
            "onPointerLeave": cx.get("bookSceneOnPointerLeave"),
            "onPointerDown": cx.get("bookSceneOnPointerDown"),
            "onPointerUp": cx.get("bookSceneOnPointerUp")
        }, [
            node!("div", {"className": "ground-shadow"}, []),
            node!("div", {"className": "edition-float"}, [
                node!(cx.get("motionDiv"), {
                    "className": "paperback",
                    "initial": false,
                    "animate": cx.get("paperbackAnimate"),
                    "transition": cx.get("paperbackTransition")
                }, [
                    node!("div", {"className": "jacket front"}, [
                        node!("img", {"src": "/art/9780441172719.webp", "alt": cx.get("imgAlt")}, [])
                    ]),
                    node!("div", {"className": "jacket rear"}, [
                        node!("div", {"className": "back-text"}, [node!("b", {}, ["DUNE"]), node!("span", {}, ["FRANK HERBERT"])]),
                        node!("div", {"className": "dune-lines"}, []),
                        node!("div", {"className": "printed-code"}, [
                            node!("img", {"alt": "ISBN barcode for Dune", "src": "/art/dune-barcode.png"}, [])
                        ]),
                        cx.when("whenBack", |_cx| (node!("i", {"className": "sample-laser"}, [])).into())
                    ]),
                    node!("div", {"className": "book-spine"}, [node!("span", {}, ["FRANK HERBERT"]), node!("b", {}, ["DUNE"])]),
                    node!("div", {"className": "book-edge"}, []),
                    node!("div", {"className": "book-top"}, []),
                    node!("div", {"className": "book-bottom"}, [])
                ])
            ])
        ]),
        node!("button", {"className": "turn-book", "onClick": cx.get("turn"), "aria-label": cx.get("turnBookAriaLabel")}, [
            node!(cx.get("rotate3d"), {"size": 16}, []),
            cx.get("turnBookText")
        ])
    ])
}

#[no_mangle]
pub extern "C" fn onboarding_rhythm(cx: Value) -> Value {
    node!("div", {"className": "rhythm-exhibit exhibit"}, [
        node!("div", {"className": "stage-grid"}, []),
        node!("div", {"className": "rhythm-face"}, [
            node!(cx.get("dial"), {
                "value": cx.get("prefsGoal"),
                "max": 7,
                "accent": cx.get("dialAccent"),
                "large": true,
                "reduce": cx.get("dialReduce")
            }, []),
            node!("div", {"className": "goal-digit"}, [
                node!(cx.get("motionB"), {
                    "key": cx.get("prefsGoal"),
                    "initial": cx.get("motionBInitial"),
                    "animate": cx.get("motionBAnimate")
                }, [cx.get("prefsGoal")]),
                node!("span", {}, ["days / week"])
            ])
        ]),
        node!("div", {"className": "meter-days", "aria-hidden": "true"}, [
            cx.each("rowsArray", |cx| (node!(cx.get("motionI"), {"key": cx.get("i"), "animate": cx.get("motionIAnimate")}, [])).into())
        ])
    ])
}

#[no_mangle]
pub extern "C" fn onboarding(cx: Value) -> Value {
    node!("main", {"className": "first-run", "style": cx.get("firstRunStyle")}, [
        node!("header", {"className": "entry-bar"}, [
            node!(cx.get("brand"), {}, []),
            cx.choice("ifReplay", |cx| (node!("button", {"className": "entry-login", "onClick": cx.get("finishReplay")}, ["Done ", node!(cx.get("check"), {"size": 16}, [])])).into(), |cx| (cx.choice("ifStep2", |cx| (node!("button", {"className": "entry-login", "onClick": cx.get("entryLoginOnClick")}, ["Log in "])).into(), |cx| (cx.when("whenRecovery", |cx| (node!("button", {"className": "entry-login", "onClick": cx.get("entryLoginOnClick")}, ["Overview"])).into())).into())).into())
        ]),
        node!("div", {
            "className": cx.get("divClassName"),
            "onTouchStart": cx.get("divOnTouchStart"),
            "onTouchEnd": cx.get("divOnTouchEnd")
        }, [
            node!("div", {"className": "entry-content"}, [
                node!("div", {"className": "entry-progress", "aria-label": cx.get("entryProgressAriaLabel")}, [
                    cx.each("rowsSteps", |cx| (node!("span", {"className": cx.get("spanClassName"), "key": cx.get("i")}, [])).into()),
                    node!("small", {}, [cx.get("smallText"), " / ", cx.get("smallText2")])
                ]),
                node!(cx.get("animatePresence"), {"mode": "wait", "initial": false}, [
                    node!(cx.get("motionDiv"), {
                        "key": cx.get("motionDivKey"),
                        "initial": cx.get("motionDivInitial"),
                        "animate": cx.get("motionDivAnimate"),
                        "exit": cx.get("motionDivExit"),
                        "transition": cx.get("motionDivTransition")
                    }, [
                        cx.choice("ifStep0", |cx| (node!("#fragment", {}, [
                            node!("h1", {}, [
                                "Build your",
                                node!("br", {}, []),
                                node!("em", {}, ["bookshelf."])
                            ]),
                            node!("p", {"className": "intro-copy"}, [
                                "Scan a book you find. Keep why you want to read it, where you left off, and the passages you want to find again."
                            ]),
                            node!("div", {"className": "entry-choices"}, [
                                node!("button", {"className": "primary advance", "onClick": cx.get("primaryAdvanceOnClick")}, [cx.get("primaryAdvanceText"), " "]),
                                cx.when("whenReplay", |cx| (node!("button", {"className": "text-button", "onClick": cx.get("textButtonOnClick")}, ["Set a reading goal"])).into())
                            ])
                        ])).into(), |cx| (cx.choice("ifStep1", |cx| (node!("#fragment", {}, [
                            node!("h1", {}, [
                                "Set your",
                                node!("br", {}, []),
                                node!("em", {}, ["reading pace."])
                            ]),
                            node!("p", {"className": "intro-copy"}, ["How many days a week do you want to read?"]),
                            node!("div", {"className": "goal-picker", "role": "group", "aria-label": "Weekly reading goal"}, [
                                cx.each("rowsArray", |cx| (node!("button", {
                                    "key": cx.get("i"),
                                    "aria-label": cx.get("buttonAriaLabel"),
                                    "aria-pressed": cx.get("buttonAriaPressed"),
                                    "onClick": cx.get("buttonOnClick")
                                }, [cx.get("buttonText")])).into())
                            ]),
                            node!("div", {"className": "accent-line"}, [
                                node!("span", {}, ["Accent color"]),
                                node!(cx.get("swatches"), {"value": cx.get("prefsAccent"), "change": cx.get("swatchesChange")}, [])
                            ]),
                            node!("div", {"className": "setup-actions"}, [
                                node!("button", {"className": "round", "aria-label": "Previous step", "onClick": cx.get("roundOnClick")}, ["Back"]),
                                node!("button", {"className": "primary advance", "onClick": cx.get("primaryAdvanceOnClick")}, [cx.get("primaryAdvanceText")])
                            ])
                        ])).into(), |cx| (node!(cx.get("authForm"), {
                            "mode": cx.get("mode"),
                            "setMode": cx.get("m"),
                            "deviceDone": cx.get("deviceDone"),
                            "recovered": cx.get("authFormRecovered")
                        }, [])).into())).into())
                    ])
                ])
            ]),
            node!("div", {"className": "entry-stage"}, [
                node!(cx.get("animatePresence"), {"mode": "wait", "initial": false}, [
                    node!(cx.get("motionDiv"), {
                        "key": cx.get("step"),
                        "className": "stage-inner",
                        "initial": cx.get("stageInnerInitial"),
                        "animate": cx.get("stageInnerAnimate"),
                        "exit": cx.get("stageInnerExit"),
                        "transition": cx.get("stageInnerTransition")
                    }, [
                        cx.choice("ifStep02", |cx| (node!(cx.get("edition"), {"reduced": cx.get("reduced")}, [])).into(), |cx| (cx.choice("ifStep1", |cx| (node!(cx.get("rhythm"), {"prefs": cx.get("prefs")}, [])).into(), |cx| (node!("div", {"className": "card-exhibit exhibit"}, [
                            node!("div", {"className": "stage-grid"}, []),
                            node!("div", {"className": "reader-pass"}, [
                                node!("div", {"className": "pass-top"}, [
                                    node!(cx.get("brand"), {}, []),
                                    node!("span", {}, ["Reader card"])
                                ]),
                                node!("div", {"className": "pass-press"}, [node!(cx.get("mark"), {}, [])]),
                                node!("div", {"className": "pass-bottom"}, [
                                    node!("span", {}, ["Personal library"]),
                                    node!("div", {"className": "mini-code"}, [])
                                ])
                            ])
                        ])).into())).into())
                    ])
                ])
            ])
        ]),
        node!("div", {"className": "entry-foot"}, [
            cx.each("rowsSteps2", |cx| (node!("button", {
                "disabled": cx.get("buttonDisabled"),
                "aria-current": cx.get("buttonAriaCurrent"),
                "key": cx.get("s"),
                "onClick": cx.get("buttonOnClick")
            }, [
                node!(cx.get("i"), {"size": 15}, []),
                cx.get("s"),
                cx.when("whenIStep", |cx| (node!(cx.get("check"), {"size": 13}, [])).into())
            ])).into())
        ])
    ])
}
