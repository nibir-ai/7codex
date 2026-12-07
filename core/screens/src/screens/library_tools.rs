use super::*;

#[no_mangle]
pub extern "C" fn library_backup(cx: Value) -> Value {
    node!("#fragment", {}, [
    node!("h3", {"className": "section-title"}, ["Backups"]),
    node!("div", {"className": "group"}, [
        node!("button", {"className": "settings-row", "onClick": cx.get("settingsRowOnClick")}, [
            node!(cx.get("archive"), {}, []),
            node!("span", {}, [
                node!("b", {}, ["Back up library"]),
                node!("small", {}, ["Save books, notes, page scans and reading history"])
            ])
        ]),
        node!("button", {"className": "settings-row", "onClick": cx.get("settingsRowOnClick2")}, [
            node!(cx.get("folderOpen"), {}, []),
            node!("span", {}, [
                node!("b", {}, ["Restore from backup"]),
                node!("small", {}, ["Merge a 7codex backup into this shelf"])
            ])
        ])
    ]),
    cx.when("whenMode", |cx| (node!(cx.get("dialog"), {"close": cx.get("dialogClose")}, [
        node!("div", {"className": "dialog-icon"}, [
            cx.choice("ifModeExport", |cx| (node!(cx.get("archive"), {}, [])).into(), |cx| (node!(cx.get("folderOpen"), {}, [])).into())
        ]),
        node!("h2", {"id": "dialog-title"}, [cx.get("dialogTitleText")]),
        node!("p", {"className": "lead"}, [cx.get("leadText")]),
        cx.when("whenModeImport", |cx| (node!("#fragment", {}, [
            node!("input", {
                "ref": cx.get("file"),
                "aria-label": "Library backup file",
                "type": "file",
                "hidden": true,
                "onChange": cx.get("libraryBackupFileOnChange")
            }, []),
            node!("button", {
                "className": "secondary full",
                "disabled": cx.get("busy"),
                "onClick": cx.get("secondaryFullOnClick")
            }, [node!(cx.get("file2"), {}, []), cx.get("secondaryFullText")]),
            cx.when("whenPreview", |cx| (node!("p", {"className": "notice", "role": "status"}, [
                node!(cx.get("check"), {"size": 16}, []),
                cx.get("previewBooks"),
                " new books · ",
                cx.get("previewNotes"),
                " new notes · ",
                cx.get("previewLogs"),
                " new reading logs"
            ])).into())
        ])).into()),
        cx.when("whenError", |cx| (node!("p", {"role": "alert", "className": "notice error"}, [cx.get("error")])).into()),
        cx.when("whenModeExportPreview", |cx| (node!("button", {
            "className": "primary full",
            "disabled": cx.get("primaryFullDisabled"),
            "onClick": cx.get("primaryFullOnClick")
        }, [cx.get("primaryFullText")])).into())
    ])).into())
])
}
