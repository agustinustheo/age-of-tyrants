-------------------------------- MODULE Hunt --------------------------------
(* The last man. Each side has one unit left that nobody ever catches: a      *)
(* flyer, say, that never fights and never lands. So nobody ever falls for    *)
(* want of people. Does the battle end all the same?                          *)
(* The two start with anything there can be, and do what they can. A few      *)
(* times luck turns: one loses something, turns a villager of the other with  *)
(* a Shaman, or brings home a relic, whose gold buys food at the Market.      *)
(* Who has villagers can gather all they need.                                *)
EXTENDS Naturals
CONSTANTS StandOff,     \* the countdown when nobody can grow again
          Restarts      \* it starts again in full after somebody could
Sides  == {1, 2}
Feather == 1            \* the Nesting Age has the same rules
Fang    == 2
Tyrant  == 3
Hold    == 2            \* 200 seconds in the game
Long    == 3            \* 300 seconds
Strokes == 2            \* how often luck turns

VARIABLES age, villagers, town, goods, wonder, hold, clock, quiet, luck, over, why
kingdoms == <<age, villagers, town, goods, wonder>>
rules    == <<hold, clock, quiet, over, why>>
vars     == <<kingdoms, rules, luck>>
Other(s) == 3 - s

Init ==
  /\ age \in [Sides -> Feather..Tyrant]
  /\ villagers \in [Sides -> BOOLEAN] /\ town \in [Sides -> BOOLEAN] /\ goods \in [Sides -> BOOLEAN]
  /\ wonder = [s \in Sides |-> FALSE] /\ hold = [s \in Sides |-> Hold]
  /\ clock = 0 /\ quiet = 0 /\ luck = Strokes /\ over = 0 /\ why = "no"

(* canGrow in src/beaten.ts. Kingdom.tla shows that it says this. *)
Grows(s) == IF villagers[s] THEN town[s] \/ age[s] >= Fang ELSE town[s] /\ goods[s]

Gather(s) == villagers[s] /\ ~goods[s] /\ goods' = [goods EXCEPT ![s] = TRUE]
             /\ UNCHANGED <<age, villagers, town, wonder>>
Train(s)  == town[s] /\ goods[s] /\ ~villagers[s]
             /\ villagers' = [villagers EXCEPT ![s] = TRUE] /\ goods' = [goods EXCEPT ![s] = FALSE]
             /\ UNCHANGED <<age, town, wonder>>
Settle(s) == villagers[s] /\ goods[s] /\ ~town[s] /\ age[s] >= Fang
             /\ town' = [town EXCEPT ![s] = TRUE] /\ goods' = [goods EXCEPT ![s] = FALSE]
             /\ UNCHANGED <<age, villagers, wonder>>
Rise(s)   == villagers[s] /\ goods[s] /\ town[s] /\ age[s] < Tyrant
             /\ age' = [age EXCEPT ![s] = @ + 1] /\ goods' = [goods EXCEPT ![s] = FALSE]
             /\ UNCHANGED <<villagers, town, wonder>>
Raise(s)  == villagers[s] /\ goods[s] /\ age[s] = Tyrant /\ ~wonder[s]
             /\ wonder' = [wonder EXCEPT ![s] = TRUE] /\ goods' = [goods EXCEPT ![s] = FALSE]
             /\ UNCHANGED <<age, villagers, town>>
Act(s)    == over = 0 /\ (Gather(s) \/ Train(s) \/ Settle(s) \/ Rise(s) \/ Raise(s))
             /\ UNCHANGED <<rules, luck>>

Lose(s) ==
  /\ UNCHANGED age
  /\ \/ villagers[s] /\ villagers' = [villagers EXCEPT ![s] = FALSE] /\ UNCHANGED <<town, goods, wonder>>
     \/ town[s] /\ town' = [town EXCEPT ![s] = FALSE] /\ UNCHANGED <<villagers, goods, wonder>>
     \/ goods[s] /\ goods' = [goods EXCEPT ![s] = FALSE] /\ UNCHANGED <<villagers, town, wonder>>
     \/ wonder[s] /\ wonder' = [wonder EXCEPT ![s] = FALSE] /\ UNCHANGED <<villagers, town, goods>>
(* The other one may have had more than one villager *)
Turn(s) ==
  /\ villagers[s] /\ ~villagers[Other(s)]
  /\ \E rest \in BOOLEAN : villagers' = [villagers EXCEPT ![s] = rest, ![Other(s)] = TRUE]
  /\ UNCHANGED <<age, town, goods, wonder>>
Relic(s) == town[s] /\ ~goods[s] /\ goods' = [goods EXCEPT ![s] = TRUE]
            /\ UNCHANGED <<age, villagers, town, wonder>>
Luck == over = 0 /\ luck > 0 /\ luck' = luck - 1 /\ UNCHANGED rules
        /\ \E s \in Sides : Lose(s) \/ Turn(s) \/ Relic(s)

(* The end of a second: everySecond in src/step.ts *)
Ends(s, w) == over' = s /\ why' = w /\ UNCHANGED <<hold, clock, quiet>>
GoesOn(s)  == town[s] \/ age[s] >= Fang
Look ==
  /\ over = 0
  /\ UNCHANGED <<kingdoms, luck>>
  /\ LET next  == [s \in Sides |-> IF wonder[s] THEN hold[s] - 1 ELSE Hold]
         grows == \E s \in Sides : Grows(s)
     IN IF GoesOn(1) # GoesOn(2)
        THEN Ends(IF GoesOn(1) THEN 1 ELSE 2, "town")
        ELSE IF \E s \in Sides : next[s] = 0
        THEN Ends(CHOOSE s \in Sides : next[s] = 0, "wonder")
        ELSE IF StandOff /\ ~grows /\ clock = 1
        THEN \E s \in Sides : Ends(s, "standoff")        \* whoever has the most left
        ELSE /\ hold' = next
             /\ quiet' = IF grows THEN 0 ELSE IF quiet < Long THEN quiet + 1 ELSE quiet
             /\ clock' = IF ~StandOff THEN 0
                         ELSE IF grows THEN (IF Restarts THEN 0 ELSE clock)
                         ELSE IF clock = 0 THEN Long ELSE clock - 1
             /\ UNCHANGED <<over, why>>

Next == Luck \/ Look \/ \E s \in Sides : Act(s)
Spec == Init /\ [][Next]_vars /\ WF_vars(Look) /\ \A s \in Sides : WF_vars(Act(s))

----------------------------------------------------------------------------
(* Every battle ends *)
AlwaysEnds == <>(over # 0)
(* By the countdown only when nobody could grow for all of its time *)
FullTime == why = "standoff" => quiet = Long /\ \A s \in Sides : ~Grows(s)
(* It runs when nobody could grow at the last look, and only then *)
Shown == StandOff /\ over = 0 => (clock > 0 <=> quiet > 0)
=============================================================================
