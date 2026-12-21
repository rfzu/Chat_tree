export function kindOf(level) {
  if (level >= 3) return "friend";
  if (level > 0) return "like";
  return "conflict";
}

export function kindLabel(level) {
  var named = scaleName(level);
  if (named) return named.charAt(0).toUpperCase() + named.slice(1);
  if (level > 0) return "Симпатия";
  return "Неприязнь";
}

export function signed(value) {
  if (value > 0) return "+" + String(value);
  return String(value).replace("-", "−");
}

function scaleName(value) {
  if (value === 5) return "любовь";
  if (value === 4 || value === 3) return "дружба";
  if (value === 0) return "нейтралитет";
  if (value === -1 || value === -2) return "неприязнь";
  if (value === -3 || value === -4) return "конфликт";
  if (value === -5) return "враги";
  return "";
}

export function ruleSentence(rule, type, index) {
  const name = id => '«' + (index[id]?.label || id) + '»';
  function describe(id, lacks, extra, missing) {
    const required = (lacks ? [] : [id]).concat(extra || []);
    const excluded = (lacks ? [id] : []).concat(missing || []);
    const present = required.length ? 'с ' + (required.length > 1 ? 'чертами ' : 'чертой ') + required.map(name).join(' и ') : '';
    const absent = excluded.length ? 'без ' + (excluded.length > 1 ? 'черт ' : 'черты ') + excluded.map(name).join(' и ') : '';
    return [present, absent].filter(Boolean).join(' и ');
  }
  if (type === 'event') {
    const from = rule.fromAll ? 'Каждый' : 'Участник события ' + name(rule.from);
    const to = rule.toAll ? 'каждого другого человека' : 'участника события ' + name(rule.to);
    return from + ' оценивает ' + to + ' на ' + signed(rule.score) + '.';
  }
  const viewer = rule.fromAll ? 'Каждый' : 'Человек ' + describe(rule.from, rule.fromLacks, rule.fromAlso, rule.fromAlsoLacks);
  let subject = 'каждого другого человека';
  if (rule.toWord) subject = 'человека с чертой, в названии которой есть «' + rule.toWord + '»,';
  else if (!rule.toAll) subject = 'человека ' + describe(rule.to, rule.lacks, rule.alsoHas, rule.alsoLacks);
  return viewer + ' оценивает ' + subject + ' на ' + signed(rule.score) + '.';
}
