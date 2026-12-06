const transitions = {
  accept: { from: "available", to: "find-elixir", needsGiver: true },
  collect: { from: "find-elixir", to: "return-elixir" },
  "turn-in": { from: "return-elixir", to: "complete", needsGiver: true }
};

export function advanceQuest(quest, event, actorId = quest.giverId) {
  const transition = transitions[event];
  if (!transition || quest.stage !== transition.from || (transition.needsGiver && actorId !== quest.giverId)) return false;
  quest.stage = transition.to;
  return true;
}
