const code = await (await fetch('https://factory.railisland.com/assets/index-BmJOTj2s.js')).text();

// Search download / export / blob related snippets
for (const key of ['download', 'Export', 'createObjectURL', 'application/octet', 'models/', '/glb', 'fetch(']) {
  let from = 0;
  let count = 0;
  while (count < 3) {
    const i = code.indexOf(key, from);
    if (i < 0) break;
    console.log('\n---', key, i, '---');
    console.log(code.slice(i - 120, i + 180));
    from = i + key.length;
    count++;
  }
}
