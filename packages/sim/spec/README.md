# How a battle ends

Two models in [TLA+](https://lamport.azurewebsites.net/tla/tla.html) of `src/beaten.ts` and what `src/step.ts` does with it. TLC, their checker, tries everything that can happen in them. The CI runs it, and so does this, with Java 11 or newer:

```sh
packages/sim/spec/check.sh
```

- `Kingdom.tla` goes through every kind of kingdom and works out what it could still do if its enemies left it alone. Who stays in can still fight, win, or get somebody who fights (`NoGhost`). Who is beaten could do none of that (`NoTheft`).
- `Battle.tla` has one player against two allies, one of them a computer. Within one second everybody can lose anything, resign, lose their connection or return. The battle ends as soon as one side is left, somebody is always left to win it, and no person falls who could go on.

The script also puts back each mistake that was once in the rules, and fails when the models do not find it:

| Name              | What went wrong                                                       |
| ----------------- | --------------------------------------------------------------------- |
| `camps`           | A Mining Camp kept a kingdom without people in the battle             |
| `no-housing`      | So did a Barracks without a house                                     |
| `no-money`        | So did a town that could not pay for a villager                       |
| `wood-twice`      | The same wood was counted for a fishing boat and for a soldier        |
| `all-fall`        | When every side fell in the same second, the battle never ended       |
| `all-resign`      | When everybody resigned in the same second, it never ended either     |
| `connection-lost` | The computer that minds a town gave up for a player who had only gone |

Two rules end a kingdom that could go on, and are meant to: the loss of the last Town Center before the Fang Age, and computer players who give up.

A model is not the game. `test/last-stand.test.ts` compares the rule with real prices and orders, and `test/ending.test.ts` puts the real game through every mix of situations.
