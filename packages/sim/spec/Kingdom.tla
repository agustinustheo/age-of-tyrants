------------------------------ MODULE Kingdom ------------------------------
(* When is a kingdom beaten? Every kingdom there can be is judged by a rule,  *)
(* and compared with what it could still do if its enemies left it alone.     *)
(*   NoGhost: who stays in can still fight, get someone who fights, or win.   *)
(*   NoTheft: who is beaten could do none of that.                            *)
(*   Grow: who is said to grow can get villagers and a town, and nobody else. *)
(* Goods are counted in what one unit takes of them.                          *)
EXTENDS Naturals, FiniteSets
CONSTANTS Rule, GrowRule

Buildings == {"tc", "castle", "house", "barracks", "dock", "shrine",
              "market", "wonder", "camp", "tower"}
Late      == {"castle", "shrine", "wonder"}      \* not before the Fang Age
Sites     == {"house", "barracks", "dock", "wonder"}     \* begun, not finished
Fighters  == {"villager", "soldier"}
Homes     == {"tc", "castle", "house"}           \* these make room for people
Plenty    == 2                                   \* more than anybody needs

(* What each building trains that can fight, and what that takes *)
Arms == [b \in Buildings |->
  CASE b = "tc"       -> {{"f"}}
    [] b = "castle"   -> {{"f","g"}, {"w","g"}}
    [] b = "barracks" -> {{"f","g"}, {"f","w"}}
    [] b = "dock"     -> {{"w","g"}, {"f","g"}}
    [] b = "shrine"   -> {{"g"}}
    [] OTHER          -> {}]
Trainers == {b \in Buildings : Arms[b] # {}}

VARIABLES late, units, done, sites, purse, relics, ally
vars == <<late, units, done, sites, purse, relics, ally>>

Init ==
  /\ late   \in BOOLEAN
  /\ units  \in SUBSET {"villager", "soldier", "boat"}
  /\ done   \in SUBSET (IF late THEN Buildings ELSE Buildings \ Late)
  /\ sites  \in {s \in SUBSET (IF late THEN Sites ELSE Sites \ Late) :
                   Cardinality(s) <= 2}
  /\ purse  \in [f : 0..1, w : 0..2, g : 0..1]
  /\ relics \in (IF "shrine" \in done THEN {"none","some","all"} ELSE {"none"})
  /\ ally   \in BOOLEAN                          \* a friend with villagers
Next == UNCHANGED vars
Spec == Init /\ [][Next]_vars

Some(n)  == IF n > Plenty THEN Plenty ELSE n
Pays(m, c) == \A k \in c : m[k] >= 1
(* An ally's villagers finish what is begun *)
Usable   == done \cup (IF ally \/ "villager" \in units THEN sites ELSE {})
Room     == Usable \cap Homes # {}
Wins     == "wonder" \in Usable \/ relics = "all"
(* The purse, a site torn down, and the gold of a relic *)
Means    == [f |-> purse.f,
             w |-> Some(purse.w + Cardinality(sites)),
             g |-> IF relics # "none" THEN Plenty
                   ELSE Some(purse.g + (IF "wonder" \in sites THEN 1 ELSE 0))]

----------------------------------------------------------------------------
(* What the game lets a kingdom do. A step pays for what it gets, so from     *)
(* here there are many ways to go, and all of them are tried.                 *)
Steps(k) ==
  (IF "boat" \in k.units /\ "dock" \in Usable
     THEN {[k EXCEPT !.m.f = Plenty]} ELSE {})
  \cup (IF "market" \in Usable /\ \E g \in {"f","w","g"} : k.m[g] > 0
     THEN {[k EXCEPT !.m = [f |-> Plenty, w |-> Plenty, g |-> Plenty]]} ELSE {})
  \cup (IF Room /\ "dock" \in Usable /\ k.m.w >= 1
     THEN {[units |-> k.units \cup {"boat"}, m |-> [k.m EXCEPT !.w = @ - 1]]} ELSE {})
  \cup (IF Room /\ \E b \in Usable : \E c \in Arms[b] : Pays(k.m, c)
     THEN {[k EXCEPT !.units = @ \cup {"soldier"}]} ELSE {})
RECURSIVE Reach(_)
Reach(S) == LET T == S \cup UNION {Steps(k) : k \in S}
            IN IF T = S THEN S ELSE Reach(T)

Ways == Reach({[units |-> units, m |-> Means]})
Hope == \/ units \cap Fighters # {}
        \/ Wins
        \/ \E k \in Ways : "soldier" \in k.units
(* With villagers and a Town Center one can rise and gather for anything. *)
(* From the Fang Age on villagers can build the Town Center.             *)
Future == \/ "villager" \in units /\ ("tc" \in Usable \/ late)
          \/ "tc" \in Usable /\ Room /\ \E k \in Ways : Pays(k.m, {"f"})

----------------------------------------------------------------------------
(* the first game: anything but walls, houses, farms and towers *)
Old == units # {} \/ (done \cup sites) \ {"house", "tower"} # {}
(* a building that trains, or a Wonder *)
Trains == units # {} \/ Usable \cap (Trainers \cup {"wonder"}) # {}
(* and room for whom it trains; boats without weapons do not count *)
Housed == units \cap Fighters # {} \/ Wins \/ (Room /\ Usable \cap Trainers # {})

(* and the means to pay: this is canGoOn in src/beaten.ts *)
Trade(m) == IF "market" \in Usable /\ \E g \in {"f","w","g"} : m[g] > 0
            THEN [f |-> Plenty, w |-> Plenty, g |-> Plenty] ELSE m
Gets(m)  == \E b \in Usable : \E c \in Arms[b] : Pays(Trade(m), c)
Ship == Means.w >= 1 \/ ("market" \in Usable /\ (Means.f > 0 \/ Means.g > 0))
Fed(price) ==
  /\ "dock" \in Usable
  /\ "boat" \in units \/ Ship
  /\ Gets([Means EXCEPT !.f = Plenty,
             !.w = IF "boat" \in units \/ @ < price THEN @ ELSE @ - price])
Paid(price) == \/ units \cap Fighters # {}
               \/ Wins
               \/ Room /\ (Gets(Means) \/ Fed(price))

In == CASE Rule = "old" -> Old [] Rule = "trains" -> Trains
        [] Rule = "housed" -> Housed
        [] Rule = "twice" -> Paid(0)   \* the same wood for a boat and a soldier
        [] Rule = "paid" -> Paid(1)

(* canGrow in src/beaten.ts *)
Hires(m) == "tc" \in Usable /\ Trade(m).f >= 1
Grows == IF GrowRule = "villagers" THEN "villager" \in units
         ELSE IF "villager" \in units THEN late \/ "tc" \in Usable
         ELSE Hires(Means) \/ ("dock" \in Usable /\ "tc" \in Usable /\ ("boat" \in units \/ Ship))

NoGhost == In => Hope
NoTheft == Hope => In
Grow    == Grows <=> Future
=============================================================================
