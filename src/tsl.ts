/**
 * TSL nodes are built by chaining proxies whose static types three does not fully describe
 * (swizzles, operators on mixed types). Shader-graph code uses this alias instead of fighting
 * them; everything outside the graphs stays strictly typed.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type N = any;
