//! Rust screen components emit elements through the browser's DOM reconciler.
//! Handles live only for a synchronous render, including any nested renders.
mod tour;

#[cfg(target_arch = "wasm32")]
mod host;
#[cfg(target_arch = "wasm32")]
use host::*;

#[cfg(target_arch = "wasm32")]
macro_rules! node {
    ($tag:expr, {$($name:literal : $value:expr),* $(,)?}, [$($child:expr),* $(,)?]) => {{
        element($tag.into(), &[$(Attribute::new($name, ($value).into())),*], &[$(($child).into()),*])
    }};
}

#[cfg(target_arch = "wasm32")]
mod guide;
#[cfg(target_arch = "wasm32")]
mod screens;
