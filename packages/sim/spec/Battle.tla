------------------------------- MODULE Battle -------------------------------
(* How a battle ends. Between two looks at the end of a second anything can   *)
(* happen to everybody at once: they lose or win back what they have, resign, *)
(* lose their connection or return. Then the rules look who falls and whether *)
(* somebody has won. Kingdom.tla says who is "stuck".                         *)
EXTENDS Naturals, FiniteSets
CONSTANT Repaired       \* which repairs are in: {"spare", "resign", "seat"}

Team      == <<1, 2, 2>>        \* one alone against two allies
Computers == {3}                \* the seats that were a computer's from the start
Hold      == 2                  \* looks a Wonder has to stand, 200 in the game
Long      == 2                  \* looks a countdown lasts when nobody can grow, 300
Players   == DOMAIN Team

(* What a kingdom has come to:                                                *)
(*   stuck   nobody who fights, and no way to get anybody                     *)
(*   few     can go on, but so little that a computer gives up                *)
(*   early   can go on, before the Fang Age and without a Town Center         *)
(*   town    can go on, has a Town Center or may build one, but no villagers  *)
(*   grows   the same with villagers, or the means to get one                 *)
(*   wonder  like town, with a Wonder or with every relic                     *)
States == {"stuck", "few", "early", "town", "grows", "wonder"}

VARIABLES state, dead, away, hold, clock, over, looked, robbed
vars == <<state, dead, away, hold, clock, over, looked, robbed>>

Left     == Players \ dead
Teams(S) == {Team[p] : p \in S}

Init ==
  /\ state = [p \in Players |-> "grows"]
  /\ dead = {} /\ away = {} /\ over = 0 /\ looked = TRUE /\ robbed = {}
  /\ hold = [p \in Players |-> Hold] /\ clock = 0

Happens ==
  /\ over = 0
  /\ \E s \in [Players -> States] : state' = [p \in Players |-> IF p \in dead THEN "stuck" ELSE s[p]]
  /\ away' \in SUBSET (Left \ Computers)
  /\ looked' = FALSE
  /\ UNCHANGED <<dead, hold, clock, over, robbed>>

Resign ==
  /\ over = 0
  /\ \E p \in Left :
       /\ "resign" \in Repaired => \E q \in Left : Team[q] # Team[p]
       /\ dead' = dead \cup {p}
       /\ state' = [state EXCEPT ![p] = "stuck"]
  /\ looked' = FALSE
  /\ UNCHANGED <<away, hold, clock, over, robbed>>

GivesUp(p) == state[p] = "few" /\
  (p \in Computers \/ (p \in away /\ "seat" \notin Repaired))

(* Who has no Town Center before the Fang Age, while another side has *)
LostTowns(S) ==
  LET goesOn == {Team[p] : p \in {q \in S : state[q] # "early"}}
  IN IF goesOn = {} THEN {} ELSE {p \in S : Team[p] \notin goesOn}

Look ==
  /\ over = 0
  /\ LET gone   == {p \in Left : state[p] = "stuck" \/ GivesUp(p)}
         rest   == Left \ gone
         towns  == LostTowns(rest)
         spared == IF rest = {} /\ Left # {} /\ "spare" \in Repaired
                   THEN {{p \in Left : Team[p] = t} : t \in Teams(Left)} ELSE {{}}
     IN \E s \in spared :
          LET stay  == (rest \ towns) \cup s
              next  == [p \in Players |->
                          IF p \in stay /\ state[p] = "wonder" THEN hold[p] - 1 ELSE Hold]
              ready == {p \in stay : next[p] = 0}
              grows == \E p \in stay : state[p] = "grows"
          IN /\ dead' = Players \ stay
             /\ hold' = next
             /\ clock' = IF grows THEN 0 ELSE IF clock = 0 THEN Long ELSE clock - 1
             /\ IF ready # {}
                THEN over' = Team[CHOOSE p \in ready : \A q \in ready : p <= q]
                ELSE IF Cardinality(Teams(stay)) = 1
                THEN over' = CHOOSE t \in Teams(stay) : TRUE
                ELSE IF clock = 1 /\ ~grows
                THEN over' \in Teams(stay)              \* whoever has the most left
                ELSE over' = 0
             /\ robbed' = robbed \cup
                  {p \in (Left \ stay) \ Computers : state[p] # "stuck" /\ p \notin towns}
             /\ state' = [p \in Players |-> IF p \in stay THEN state[p] ELSE "stuck"]
  /\ looked' = TRUE
  /\ UNCHANGED away

Next == Happens \/ Resign \/ Look \/ (over # 0 /\ UNCHANGED vars)
Spec == Init /\ [][Next]_vars

----------------------------------------------------------------------------
(* Somebody is always left to win *)
Somebody == Left # {}
(* As soon as one side is left the battle is over *)
Ends == looked /\ Cardinality(Teams(Left)) <= 1 => over # 0
(* The winner is still there *)
Winner == over # 0 => over \in Teams(Left)
(* Who has nothing left does not hang on *)
NoGhost == looked /\ over = 0 => \A p \in Left : state[p] # "stuck"
(* No person falls who could go on, but for the loss of their last town *)
NoTheft == robbed = {}
(* While the battle goes on a countdown runs exactly when nobody left can grow *)
Counts == looked /\ over = 0 => (clock > 0 <=> \A p \in Left : state[p] # "grows")
(* Without a town nobody plays on against those who have one *)
Towns == looked /\ over = 0 => LostTowns(Left) = {}
=============================================================================
