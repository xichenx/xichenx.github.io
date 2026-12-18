(() => {
  'use strict';

  function numberHeadings(levels) {
    const sections = [];
    return levels.map(level => {
      while (sections.length > 1 && sections.at(-2).level >= level) sections.pop();
      const current = sections.at(-1);
      if (current && level <= current.level) {
        current.level = level;
        current.number++;
      } else {
        sections.push({ level, number: 1 });
      }
      return sections.map(section => section.number).join('.');
    });
  }

  if (typeof module === 'object' && module.exports) module.exports = numberHeadings;
  else window.MoriiTocNumbers = numberHeadings;
})();
