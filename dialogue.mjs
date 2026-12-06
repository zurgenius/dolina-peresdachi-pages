// Compact hand-tagged Markov lexicon. The lexical chains are original project text, not a sentence bank.
const roles = {
  alchemist: { name: "Лаборантка Вера", voice: ["реактив", "колба", "раствор", "протокол", "осадок"], build: ["лабораторную", "полевую", "контрольную"] },
  spirit: { name: "Дух-проводник", voice: ["эхо", "фонарь", "заросли", "поворот", "ручей"], build: ["призрачную", "ветхую", "невидимую"] },
  student: { name: "Староста Илья", voice: ["зачётка", "конспект", "дедлайн", "пара", "деканат"], build: ["дежурную", "складную", "временную"] }
};

const grammar = {
  meet: {
    predicates: ["вижу", "проверяю", "караулю", "обхожу", "считаю"],
    tails: ["здесь скоро стемнеет", "до пересдачи осталось всего ничего", "тропа сегодня особенно скользкая", "фонари уже зажглись", "выход дальше по дорожке"]
  },
  request: {
    predicates: ["Проверь", "Обойди", "Подсвети", "Найди", "Передай", "Подержи"],
    tails: ["пожалуйста, а я пока посторожу тропу", "я здесь подожду", "только не задерживайся", "потом поверни к проспекту", "мне одному тут не справиться"]
  },
  attack: {
    predicates: ["чувствую", "переживу", "запомню", "не люблю", "замечаю", "записываю"],
    tails: ["дай мне секунду прийти в себя", "в следующий раз предупреди", "зато я теперь точно проснулся", "запишу это в журнал", "только сдачу сегодня не отменяю"]
  },
  build: {
    predicates: ["Ставлю", "Собираю", "Чиню", "Укрепляю", "Монтирую", "Налаживаю"],
    tails: ["короткий путь я оставлю свободным", "теперь будет где передохнуть", "только не разбей её до утра", "проверяющий всё равно найдёт к чему придраться", "а сам я скоро вернусь к тропе"]
  }
};

// The source is an authored semantic co-occurrence corpus: adjacent concepts are transition evidence.
const corpus = [
  ["student", ["зачётка", "вижу", "пара", "проверяю", "дедлайн", "караулю", "конспект", "обхожу", "пересдача", "вижу", "выход", "маршрут", "проверяю", "зачётка"]],
  ["student", ["лаборатория", "вижу", "реактив", "проверяю", "колба", "обхожу", "осадок", "караулю", "протокол", "реактив"]],
  ["student", ["студент", "искры", "заклинание", "оглушение", "тишина", "мост"]],
  ["student", ["скамья", "фонарь", "тропа", "мостик", "ручей", "парк"]],
  ["spirit", ["эхо", "вижу", "фонарь", "караулю", "тропа", "обхожу", "поворот", "проверяю", "выход", "эхо"]],
  ["alchemist", ["колба", "проверяю", "реактив", "вижу", "раствор", "караулю", "осадок", "обхожу", "протокол", "колба"]],
  ["student", ["скамья", "передышка", "студент", "конспект", "фонарь", "дедлайн"]]
];

const chains = new Map();
for (const [role, words] of corpus) for (let i = 0; i < words.length - 1; i++) {
  const key = `${role}:${words[i]}`;
  const next = chains.get(key) || new Map();
  next.set(words[i + 1], (next.get(words[i + 1]) || 0) + 1);
  chains.set(key, next);
}

function pick(items, random) { return items[Math.floor(random() * items.length)]; }
function markovWord(role, seed, fallback, random) {
  const chain = chains.get(`${role}:${seed}`);
  if (!chain) return pick(fallback, random);
  const entries = [...chain].filter(([word]) => fallback.includes(word));
  if (!entries.length) return pick(fallback, random);
  const total = entries.reduce((sum, [, weight]) => sum + weight, 0);
  let point = random() * total;
  for (const [word, weight] of entries) { point -= weight; if (point < 0) return word; }
  return pick(fallback, random);
}

export function makeDialogue(role, event, context = {}, random = Math.random) {
  const voice = roles[role], form = grammar[event];
  if (!voice || !form) return null;
  const object = context.object || (event === "attack" ? "искру" : event === "build" ? "лавку" : "фонарь");
  const place = context.place || "на речной тропе";
  const subject = "Я";
  const predicate = markovWord(role, pick(voice.voice, random), form.predicates, random);
  const tail = pick(form.tails, random);
  const modifier = pick(voice.build, random);
  let line;
  if (event === "request") line = `${predicate} ${object} ${place}; ${tail}.`;
  else if (event === "attack") line = `Ай! Я ${predicate.toLowerCase()} такую ${object} ${place}; ${tail}.`;
  else if (event === "build") line = `${subject} ${predicate.toLowerCase()} ${modifier} ${object} ${place}; ${tail}.`;
  else line = `${subject} ${predicate.toLowerCase()} ${object} ${place}; ${tail}.`;
  line = line[0].toLocaleUpperCase("ru-RU") + line.slice(1);
  return { name: voice.name, line };
}

export const dialogueRoles = Object.keys(roles);
export const dialogueEvents = Object.keys(grammar);
