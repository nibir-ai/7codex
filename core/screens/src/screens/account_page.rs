use super::*;

#[no_mangle]
pub extern "C" fn account_page_row(cx: Value) -> Value {
    node!("button", {"className": "settings-row", "disabled": cx.get("busy"), "onClick": cx.get("fn")}, [
        node!(cx.get("icon"), {}, []),
        node!("span", {}, [
            node!("b", {}, [cx.get("title")]),
            node!("small", {}, [cx.get("detail")])
        ])
    ])
}

#[no_mangle]
pub extern "C" fn account_settings(cx: Value) -> Value {
    node!("div", {"className": "account-page"}, [
        node!("section", {"className": "identity-card"}, [
            node!("div", {"className": "avatar big"}, [cx.get("avatarBigText")]),
            node!("div", {}, [
                node!("h2", {}, [cx.get("aName")]),
                node!("p", {}, [cx.get("aEmail")])
            ]),
            node!("button", {"className": "secondary", "onClick": cx.get("secondaryOnClick")}, ["Edit name"])
        ]),
        node!("div", {"className": "account-columns"}, [
            node!("section", {}, [
                node!("h3", {"className": "section-title"}, ["Library"]),
                node!("div", {"className": "group"}, [
                    node!("div", {"className": "sync-row"}, [
                        cx.choice("ifIsCloud", |cx| (node!(cx.get("cloud"), {}, [])).into(), |cx| (node!(cx.get("lockKeyhole"), {}, [])).into()),
                        node!("span", {}, [
                            node!("b", {}, [cx.get("bText")]),
                            node!("small", {}, [cx.get("smallText")])
                        ]),
                        cx.when("whenIsCloud", |cx| (node!("button", {"className": "round", "aria-label": "Sync now", "onClick": cx.get("roundOnClick")}, [
                            node!(cx.get("refreshCw"), {"size": 17, "className": cx.get("refreshCwClassName")}, [])
                        ])).into())
                    ]),
                    cx.get("groupText"),
                    cx.get("groupText2"),
                    cx.get("groupText3"),
                    cx.get("tourRow")
                ]),
                cx.when("whenAndroidReader", |cx| (node!("#fragment", {}, [
                    node!("h3", {"className": "section-title"}, ["Home screen widgets"]),
                    node!("div", {"className": "group"}, [
                        cx.each("rowsDeskContinueReadingYourBookAnd", |cx| (node!("button", {"key": cx.get("kind"), "className": "settings-row", "onClick": cx.get("settingsRowOnClick")}, [
                            node!(cx.get("icon"), {}, []),
                            node!("span", {}, [
                                node!("b", {}, [cx.get("title")]),
                                node!("small", {}, [cx.get("detail")])
                            ])
                        ])).into())
                    ])
                ])).into()),
                node!(cx.get("libraryTools"), {"library": cx.get("aLibrary"), "change": cx.get("change"), "tell": cx.get("tell")}, []),
                node!("h3", {"className": "section-title"}, ["Access"]),
                node!("div", {"className": "group"}, [cx.get("groupText4"), cx.get("groupText5"), cx.get("groupText6")])
            ]),
            node!("section", {}, [
                node!("h3", {"className": "section-title"}, ["Preferences"]),
                node!("div", {"className": "group pref-group"}, [
                    node!("div", {"className": "setting-title"}, [
                        node!(cx.get("palette"), {}, []),
                        node!("b", {}, ["Accent color"])
                    ]),
                    node!(cx.get("swatches"), {"value": cx.get("prefsAccent"), "change": cx.get("swatchesChange")}, []),
                    node!("div", {"className": "weekly-preference"}, [
                        node!("div", {}, [
                            node!("b", {}, ["Reading goal"]),
                            node!("small", {}, [cx.get("smallText2"), " ", cx.get("smallText3"), " per week"])
                        ]),
                        node!("div", {"className": "goal-picker", "role": "group", "aria-label": "Reading goal"}, [
                            cx.each("rows123456", |cx| (node!("button", {
                                "key": cx.get("n"),
                                "disabled": cx.get("busy"),
                                "aria-label": cx.get("buttonAriaLabel"),
                                "aria-pressed": cx.get("buttonAriaPressed"),
                                "onClick": cx.get("buttonOnClick")
                            }, [cx.get("n")])).into())
                        ])
                    ]),
                    cx.each("rowsMotionHapticsAsConst", |cx| (node!("button", {
                        "key": cx.get("k"),
                        "role": "switch",
                        "aria-checked": cx.get("switchRowAriaChecked"),
                        "className": "switch-row",
                        "disabled": cx.get("busy"),
                        "onClick": cx.get("switchRowOnClick")
                    }, [
                        node!("span", {}, [cx.get("spanText")]),
                        node!("i", {"className": cx.get("iClassName")}, [node!("i", {}, [])])
                    ])).into())
                ]),
                node!("div", {"className": "account-privacy"}, [
                    node!("a", {"href": "/privacy/index.html"}, ["Privacy and your data"]),
                    node!("small", {}, ["7codex ", cx.get("version")])
                ])
            ])
        ]),
        cx.when("whenErrorAction", |cx| (node!("p", {"role": "alert", "className": "notice error"}, [cx.get("error")])).into()),
        cx.when("whenAction", |cx| (node!(cx.get("dialog"), {"close": cx.get("dialogClose")}, [
            node!("div", {"className": "dialog-icon"}, [node!(cx.get("shieldCheck"), {}, [])]),
            node!("h2", {"id": "dialog-title"}, [cx.get("dialogTitleText")]),
            cx.choice("ifActionConflictsIsCloud", |cx| (node!("div", {}, [
                cx.each("rowsAConflicts", |cx| (node!("div", {"className": "conflict", "key": cx.get("k")}, [
                    node!("b", {}, [cx.get("k")]),
                    cx.each("rowsTrueFalse", |cx| (node!("button", {"key": cx.get("secondaryKey"), "className": "secondary", "onClick": cx.get("secondaryOnClick")}, [cx.get("secondaryText")])).into())
                ])).into())
            ])).into(), |cx| (node!("form", {"onSubmit": cx.get("formOnSubmit")}, [
                cx.when("whenActionName", |cx| (node!("label", {}, [
                    "Reader name",
                    node!("input", {
                        "required": true,
                        "maxLength": 64,
                        "value": cx.get("value"),
                        "onChange": cx.get("inputOnChange"),
                        "autoFocus": true
                    }, [])
                ])).into()),
                cx.when("whenActionPassword", |cx| (cx.choice("ifIsCloud", |cx| (node!("p", {"className": "lead"}, ["Send a recovery link to ", cx.get("aEmail"), "."])).into(), |cx| (node!("#fragment", {}, [
                    node!("label", {}, [
                        "Current password",
                        node!("input", {
                            "required": true,
                            "type": "password",
                            "autoComplete": "current-password",
                            "value": cx.get("secret"),
                            "onChange": cx.get("inputOnChange")
                        }, [])
                    ]),
                    node!("label", {}, [
                        "New password",
                        node!("input", {
                            "required": true,
                            "type": "password",
                            "autoComplete": "new-password",
                            "minLength": 8,
                            "value": cx.get("value"),
                            "onChange": cx.get("inputOnChange2")
                        }, [])
                    ])
                ])).into())).into()),
                cx.when("whenActionImport", |cx| (node!("#fragment", {}, [
                    node!("p", {"className": "lead"}, [
                        "Use the credentials of the device library you want to import. Existing synced entries take priority."
                    ]),
                    node!("label", {}, [
                        "Device library email",
                        node!("input", {
                            "required": true,
                            "type": "email",
                            "value": cx.get("value"),
                            "onChange": cx.get("inputOnChange")
                        }, [])
                    ]),
                    node!("label", {}, [
                        "Device library password",
                        node!("input", {
                            "required": true,
                            "type": "password",
                            "value": cx.get("secret"),
                            "onChange": cx.get("inputOnChange2")
                        }, [])
                    ])
                ])).into()),
                cx.when("whenActionDelete", |cx| (node!("#fragment", {}, [
                    node!("p", {"className": "notice error"}, [
                        "Your books, page scans, notes and reading history will be permanently deleted. Enter ",
                        cx.get("aEmail"),
                        " to confirm."
                    ]),
                    node!("label", {}, [
                        "Confirm email",
                        node!("input", {
                            "required": true,
                            "type": "email",
                            "value": cx.get("value"),
                            "onChange": cx.get("inputOnChange")
                        }, [])
                    ]),
                    cx.when("whenIsCloud", |cx| (node!("label", {}, [
                        "Password",
                        node!("input", {
                            "required": true,
                            "type": "password",
                            "value": cx.get("secret"),
                            "onChange": cx.get("inputOnChange")
                        }, [])
                    ])).into())
                ])).into()),
                cx.when("whenError", |cx| (node!("p", {"role": "alert", "className": "notice error"}, [cx.get("error")])).into()),
                node!("button", {"disabled": cx.get("buttonDisabled"), "className": cx.get("buttonClassName")}, [cx.get("buttonText")])
            ])).into())
        ])).into())
    ])
}
