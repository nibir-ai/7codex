#[repr(transparent)]
#[derive(Clone, Copy)]
pub struct Value(pub u32);

#[repr(C)]
pub struct Attribute {
    name: *const u8,
    len: usize,
    value: Value,
}

#[link(wasm_import_module = "dom")]
extern "C" {
    fn string(ptr: *const u8, len: usize) -> Value;
    fn number(value: f64) -> Value;
    fn property(scope: Value, key: *const u8, len: usize) -> Value;
    fn truthy(value: Value) -> bool;
    fn integer(value: Value) -> u32;
    fn length(list: Value) -> usize;
    fn item(list: Value, index: usize) -> Value;
    fn list(items: *const Value, count: usize) -> Value;
    fn create(
        tag: Value,
        attrs: *const Attribute,
        attr_count: usize,
        children: *const Value,
        child_count: usize,
    ) -> Value;
}

impl From<&'static str> for Value {
    fn from(s: &'static str) -> Self {
        unsafe { string(s.as_ptr(), s.len()) }
    }
}
impl From<bool> for Value {
    fn from(b: bool) -> Self {
        Value(if b { 1 } else { 0 })
    }
}
impl From<i32> for Value {
    fn from(n: i32) -> Self {
        unsafe { number(n as f64) }
    }
}
impl From<f64> for Value {
    fn from(n: f64) -> Self {
        unsafe { number(n) }
    }
}
impl Attribute {
    pub fn new(name: &'static str, value: Value) -> Self {
        Self {
            name: name.as_ptr(),
            len: name.len(),
            value,
        }
    }
}
pub fn element(tag: Value, attrs: &[Attribute], children: &[Value]) -> Value {
    unsafe {
        create(
            tag,
            attrs.as_ptr(),
            attrs.len(),
            children.as_ptr(),
            children.len(),
        )
    }
}

impl Value {
    pub fn get(self, name: &'static str) -> Self {
        unsafe { property(self, name.as_ptr(), name.len()) }
    }
    pub fn visible(self) -> bool {
        unsafe { truthy(self) }
    }
    pub fn integer(self) -> u32 {
        unsafe { integer(self) }
    }
    pub fn when(self, name: &'static str, render: impl FnOnce(Self) -> Self) -> Self {
        let scope = self.get(name);
        if scope.visible() {
            render(scope)
        } else {
            scope
        }
    }
    pub fn choice(
        self,
        name: &'static str,
        yes: impl FnOnce(Self) -> Self,
        no: impl FnOnce(Self) -> Self,
    ) -> Self {
        let choice = self.get(name);
        let scope = unsafe { item(choice, 1) };
        if unsafe { item(choice, 0) }.visible() {
            yes(scope)
        } else {
            no(scope)
        }
    }
    pub fn each(self, name: &'static str, render: impl Fn(Self) -> Self) -> Self {
        let rows = self.get(name);
        let children: Vec<_> = (0..unsafe { length(rows) })
            .map(|i| render(unsafe { item(rows, i) }))
            .collect();
        unsafe { list(children.as_ptr(), children.len()) }
    }
}
