// Fixture for flowchart tests — do not import externally

export function processItems(items: string[]): string {
  let result = '';

  for (const item of items) {
    if (item.startsWith('A')) {
      result += item.toUpperCase();
    } else {
      result += item.toLowerCase();
    }
  }

  return result;
}

export function standalone(): void {
  const x = 1;
  console.log(x);
}
