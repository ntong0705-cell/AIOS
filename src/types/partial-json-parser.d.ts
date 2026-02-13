declare module 'partial-json-parser' {
  /**
   * Parse a partial JSON string
   * @param json - The JSON string to parse (can be incomplete)
   * @returns The parsed value
   */
  export function parse(json: string): unknown;

  /**
   * Default export for CommonJS compatibility
   */
  export default parse;
}
