// Shared code mentions structuredClone (not used by the plugin, and tree-shaken
// out of the bundle); declare it so the plugin typechecks without DOM types.
declare function structuredClone<T>(value: T): T
