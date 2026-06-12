import { describe, it, expect } from 'vitest';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { functionFlowchart } from '../src/flowchart.js';

const here = dirname(fileURLToPath(import.meta.url));
const sampleFile = join(here, 'fixtures/flowchart/sample.ts');

describe('functionFlowchart', () => {
  it('returns non-null for a line inside processItems', () => {
    // processItems starts at line 3 — pick line 5 (inside the function body)
    const result = functionFlowchart(sampleFile, 5);
    expect(result).not.toBeNull();
  });

  it('returns correct name for processItems', () => {
    const result = functionFlowchart(sampleFile, 5);
    expect(result!.name).toBe('processItems');
  });

  it('mermaid string starts with flowchart TD', () => {
    const result = functionFlowchart(sampleFile, 5);
    expect(result!.mermaid).toContain('flowchart TD');
  });

  it('contains a decision node (curly braces) for the if statement', () => {
    const result = functionFlowchart(sampleFile, 5);
    // Decision nodes are rendered as { "..." }
    expect(result!.mermaid).toMatch(/\{/);
  });

  it('contains a loop node (stadium/subroutine) for the for..of loop', () => {
    const result = functionFlowchart(sampleFile, 5);
    // Loop nodes are rendered as [["loop: ..."]]
    expect(result!.mermaid).toContain('loop:');
  });

  it('contains a terminal node for the return statement', () => {
    const result = functionFlowchart(sampleFile, 5);
    // Terminal nodes are rendered as ([ "..." ])
    expect(result!.mermaid).toContain('return');
  });

  it('returns null for a line number beyond the file (no function there)', () => {
    const result = functionFlowchart(sampleFile, 99999);
    expect(result).toBeNull();
  });

  it('returns null for a non-existent file', () => {
    const result = functionFlowchart('/does/not/exist.ts', 1);
    expect(result).toBeNull();
  });

  it('picks standalone function when line is inside it', () => {
    // standalone() starts at line 16
    const result = functionFlowchart(sampleFile, 17);
    expect(result).not.toBeNull();
    expect(result!.name).toBe('standalone');
  });
});
