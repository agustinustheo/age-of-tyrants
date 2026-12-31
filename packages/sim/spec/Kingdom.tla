------------------------------ MODULE Kingdom ------------------------------
(* When is a kingdom beaten? Every kingdom there can be is judged by a rule,  *)
(* and compared with what it could still do if its enemies left it alone.     *)
(*   NoGhost: who stays in can still fight, get someone who fights, or win.   *)
(*   NoTheft: who is beaten could do none of that.                            *)
(* A resource in the purse means enough of it for one unit.                   *)
EXTENDS Naturals, FiniteSets, TLC
CONSTANTS Rule, TownRule, Computer

Buildings == {"tc", "castle", "house", "barracks", "dock", "shrine",
              "market", "wonder", "camp", "tower"}
Late      == {"castle", "shrine", "wonder"}      \* not before the Fang Age
Sites     == {"house", "barracks", "wonder"}     \* begun, not finished
Goods     == {"f", "w", "g"}
Fighters  == {"villager", "soldier"}
Homes     == {"tc", "castle", "house"}           \* these make room for people

(* What each building trains that can fight, and what that takes *)
Arms == [b \in Buildings |->
  CASE b = "tc"       -> {{"f"}}
    [] b = "castle"   -> {{"f","g"}, {"w","g"}}
    [] b = "barracks" -> {{"f","g"}, {"f","w"}}
    [] b = "dock"     -> {{"w","g"}, {"f","g"}}
    [] b = "shrine"   -> {{"g"}}
    [] OTHER          -> {}]
Refund == [s \in Sites |-> IF s = "wonder" THEN {"w","g"} ELSE {"w"}]

VARIABLES late, units, done, sites, purse, relics, ally
vars == <<late, units, done, sites, purse, relics, ally>>

Init ==
  /\ late   \in BOOLEAN
  /\ units  \in SUBSET {"villager", "soldier", "boat"}
  /\ done   \in SUBSET (IF late THEN Buildings ELSE Buildings \ Late)
  /\ sites  \in SUBSET (IF late THEN Sites ELSE Sites \ Late)
  /\ purse  \in SUBSET Goods
  /\ relics \in (IF "shrine" \in done THEN {"none","some","all"} ELSE {"none"})
  /\ ally   \in BOOLEAN                          \* a friend with villagers
Next == UNCHANGED vars
Spec == Init /\ [][Next]_vars

----------------------------------------------------------------------------
Refunds == UNION {Refund[s] : s \in sites}

(* What the game lets a kingdom do, again and again until nothing is new *)
Grow(k) ==
  LET built == k.built \cup (IF ally \/ "villager" \in k.units THEN sites ELSE {})
      money == k.purse
        \cup Refunds
        \cup (IF relics # "none" THEN {"g"} ELSE {})
        \cup (IF "boat" \in k.units /\ "dock" \in built THEN {"f"} ELSE {})
        \cup (IF "market" \in built /\ k.purse # {} THEN Goods ELSE {})
      room  == built \cap Homes # {}
      new   == (IF room /\ \E b \in built : \E c \in Arms[b] : c \subseteq money
                THEN {"soldier"} ELSE {})
        \cup (IF room /\ "dock" \in built /\ "w" \in money THEN {"boat"} ELSE {})
  IN [units |-> k.units \cup new, built |-> built, purse |-> money]
RECURSIVE Best(_)
Best(k) == LET n == Grow(k) IN IF n = k THEN k ELSE Best(n)

Hope ==
  LET k == Best([units |-> units, built |-> done, purse |-> purse])
  IN k.units \cap Fighters # {} \/ "wonder" \in k.built \/ relics = "all"

----------------------------------------------------------------------------
Usable == done \cup (IF ally \/ "villager" \in units THEN sites ELSE {})
Trainers == {b \in Buildings : Arms[b] # {}}
Room == Usable \cap Homes # {}

(* the first game: anything but walls, houses, farms and towers *)
Old == units # {} \/ (done \cup sites) \ {"house", "tower"} # {}
(* the first repair: a building that trains, or a Wonder *)
Trains == units # {} \/ Usable \cap (Trainers \cup {"wonder"}) # {}
(* and with room for whom it trains; boats without weapons do not count *)
Housed == units \cap Fighters # {} \/ "wonder" \in Usable \/ relics = "all"
          \/ (Room /\ Usable \cap Trainers # {})
(* and with the means to pay *)
Paid ==
  LET p0 == purse \cup Refunds
                  \cup (IF relics # "none" THEN {"g"} ELSE {})
      p1 == p0 \cup (IF "dock" \in Usable /\ ("boat" \in units \/ (Room /\ "w" \in p0))
                     THEN {"f"} ELSE {})
      p2 == IF "market" \in Usable /\ p1 # {} THEN Goods ELSE p1
  IN units \cap Fighters # {} \/ "wonder" \in Usable \/ relics = "all"
     \/ (Room /\ \E b \in Usable : \E c \in Arms[b] : c \subseteq p2)

ByRule == CASE Rule = "old" -> Old [] Rule = "trains" -> Trains
            [] Rule = "housed" -> Housed [] Rule = "paid" -> Paid
In == /\ ByRule
      /\ TownRule => (late \/ "tc" \in done \/ ally)
      /\ Computer => ("villager" \in units \/ ("tc" \in done /\ "f" \in purse))

NoGhost == In => Hope
NoTheft == Hope => In
=============================================================================
