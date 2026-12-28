// Isolated-world content script. Extract only named columns; never infer a
// monthly volume from bid, match type, competition or the position of a row.
(() => {
  // Baidu returns separate figures for e.g. 'chatgpt' and 'chat gpt'.
  const key = value => String(value ?? '').normalize('NFKC').toLowerCase().trim().replace(/\s+/g, ' ');
  const wordLabel = /^(关键词|推荐关键词|相关关键词|拓展关键词|扩展关键词)$/;
  const volumeLabel = /^月(?:平)?均搜索量(?:\(次\))?$/;
  const plannerLabel = /^(?:点击指导价(?:\(元\))?|匹配模式|竞争激烈程度|竞争程度|日均搜索量)$/;
  const badLayout = () => Error('无法对应结果列，请刷新规划师后重试或在Payo切换查询方式。');
  const label = text => key(text).replace(/\s/g, '').replace(/[↑↓↕⇅▲▼△▽?]+$/g, '');

  function columns(header, mode, pasted = false) {
    const names = header.map(label);
    const word = names.findIndex(name => wordLabel.test(name));
    const volume = names.findIndex(name => volumeLabel.test(name));
    if (word < 0 || mode === 'volume' && volume < 0) return null;
    if (!pasted && names[word] === '关键词' && volume < 0 && !names.some(name => plannerLabel.test(name))) return null;
    if (names.filter(name => wordLabel.test(name)).length > 1 ||
        names.filter(name => volumeLabel.test(name)).length > 1) throw badLayout();
    return { word, volume, width: names.length };
  }

  function monthly(text) {
    const value = text.normalize('NFKC').trim();
    if (/^<\s*5$/.test(value)) return '<5';
    if (!/^(?:\d+|\d{1,3}(?:,\d{3})+)$/.test(value)) return;
    const n = Number(value.replaceAll(',', ''));
    if (Number.isSafeInteger(n) && n <= 1e12) return n;
  }

  function extract(rows, indices, mode, pasted = false) {
    if (mode !== 'volume' && mode !== 'expand') throw badLayout();
    const result = new Map();
    for (const row of rows) {
      if (row.length !== indices.width) throw badLayout();
      const keyword = row[indices.word].trim();
      if (!keyword || keyword === '/' || /^[-—]+$/.test(keyword)) continue;
      if (keyword.length > 80 || /[\p{Cc}\u200b-\u200d\ufeff<>;,，；、]|^[=+@]|…|\.\.\.$/u.test(keyword)) {
        if (pasted) throw Error('请检查关键词，每行仅填写一个完整的关键词。');
        continue;
      }
      const id = key(keyword);
      if (mode === 'expand') {
        if (!result.has(id)) result.set(id, { keyword });
        continue;
      }
      const volume = monthly(row[indices.volume]);
      if (volume === undefined) continue;
      if (!result.has(id)) result.set(id, { keyword, volume });
      else if (result.get(id).volume !== volume) throw Error('同一关键词的月均搜索量不一致，请核对后重试。');
    }
    return [...result.values()];
  }

  function parsePaste(text, mode) {
    if (typeof text !== 'string' || text.length > 1_000_000) throw badLayout();
    // Preserve leading empty checkbox columns; trimming a whole TSV line
    // would silently shift a bid or an estimate into another column.
    const rows = text.split(/\r\n?|\n/).filter(line => line.trim())
      .map(line => line.split('\t').map(cell => cell.trim().replace(/^"(.*)"$/, '$1')));
    if (!rows.length) return [];
    const indices = columns(rows[0], mode, true);
    if (indices) return extract(rows.slice(1), indices, mode, true);
    if (mode === 'expand' && rows.every(row => row.length === 1)) {
      return extract(rows, { word: 0, width: 1 }, mode, true);
    }
    throw badLayout();
  }

  function visible(element) {
    if (element.closest('[hidden],[aria-hidden="true"]')) return false;
    if (element.checkVisibility) return element.checkVisibility({ opacityProperty: true, visibilityProperty: true });
    for (let node = element; node; node = node.parentElement) {
      const style = getComputedStyle(node);
      if (style.display === 'none' || style.visibility === 'hidden' || style.opacity === '0') return false;
    }
    return true;
  }

  const plain = cell => (cell.innerText ?? cell.textContent ?? '').trim();
  function read(mode) {
    const scope = mode === 'expand' ? '.kr-common-page-container' : '.krflow-page-container';
    const tables = [...document.querySelectorAll(scope + ' .one-access-table-main')].filter(visible);
    const candidates = [];
    for (const table of tables) {
      // Baidu renders header and body as separate, scrollable tables.
      // Never pair columns across different tables, tabs or sticky clones.
      const headers = [...table.querySelectorAll('.one-access-table-header table > thead > tr')].filter(visible);
      if (headers.length !== 1) continue;
      const indices = columns([...headers[0].cells].map(cell => visible(cell) ? plain(cell) : ''), mode);
      if (!indices) continue;
      const bodies = [...table.querySelectorAll('.one-access-table-body table > tbody')].filter(visible);
      if (bodies.length !== 1) throw badLayout();
      const data = [];
      for (const row of bodies[0].rows) {
        if (!visible(row)) continue;
        const cells = [...row.cells];
        // Virtualized rows may contain numbers while the keyword is empty.
        // Do not align names and volumes using independent lists or indexes.
        const word = cells[indices.word];
        if (!word || !visible(word) || !plain(word)) continue;
        if (cells.some(cell => cell.colSpan > 1 || cell.rowSpan > 1)) throw badLayout();
        data.push(cells.map((cell, i) => (i === indices.word || mode === 'volume' && i === indices.volume)
          && visible(cell) ? plain(cell) : ''));
      }
      candidates.push(extract(data, indices, mode));
    }
    if (!candidates.length) throw badLayout();
    // Fixed-column clones can duplicate the entire visible result.
    if (candidates.some(result => JSON.stringify(result) !== JSON.stringify(candidates[0]))) {
      throw Error('检测到多张关键词表，请只保留当前查询结果。');
    }
    return candidates[0];
  }

  globalThis.payoResults = { read, parsePaste, key };
})();
