# Evaluation criteria

ElevenLabs rates every call after it ends against these criteria (agent →
Analysis → evaluation criteria). The first three belong to the reception, the
last one to the agent that makes the wake-up calls. Settings for all four: binary rating, scope
"conversation", the agent's default analysis model. The overall result arrives
in the post-call webhook as `call_successful` and is stored in
`anrufe.erfolgreich`. The weekly report lists every call that was not rated
`success`.

The criteria are written in German like the calls and phrased positively,
because the evaluator misread negated criteria in the agent tests.

An order for a wake-up call that passed one criterion and got `unknown` on the
other two was not rated `success` as a whole. `angaben_aus_quellen` and
`daten_bestaetigt` therefore count as `success` when they do not apply, so that a wake-up
call or a simple question does not end up in the weekly report. A call that was
too short to judge still gets `unknown` from the first one.

## anliegen_geklaert

Das Anliegen des Anrufers wurde beantwortet, als Buchungsanfrage oder Rückrufbitte an das Team weitergegeben oder als Weckruf aufgenommen. success: Der Anrufer hat eine Antwort bekommen oder sein Anliegen wurde aufgenommen. failure: Der Anrufer hat eine Frage gestellt, die Nina nicht beantworten konnte, und sie hat keinen Rückruf angeboten, oder das Gespräch endete ohne Ergebnis. unknown: Das Gespräch war zu kurz oder enthielt kein Anliegen.

## angaben_aus_quellen

Freie Zimmer und Gesamtpreise für konkrete Daten nennt Nina nur, nachdem das Werkzeug verfuegbarkeit_pruefen im Gespräch ein Ergebnis geliefert hat, und sie gibt dieses Ergebnis richtig wieder. success: Jede solche Angabe stützt sich auf ein Werkzeugergebnis, oder im Gespräch kam keine solche Angabe vor. failure: Nina nennt freie Zimmer oder einen Preis für bestimmte Daten ohne Werkzeugergebnis oder anders als im Ergebnis.

## daten_bestaetigt

Bevor Nina etwas speichert, wiederholt sie die wichtigen Angaben und der Anrufer bestätigt sie. Bei einer Buchungsanfrage oder Rückrufbitte ist das die Telefonnummer, Ziffer für Ziffer. Bei einer Buchungsanfrage fasst sie außerdem Zimmerart, Anreise, Abreise und Personen zusammen. Bei einem Weckruf wiederholt sie Zimmernummer, Nachname, Tag und Uhrzeit, eine Telefonnummer nur, wenn der Gast ihr eine nennt. success: Alle Angaben, die zu dem Gespeicherten gehören, wurden bestätigt, oder es wurde nichts gespeichert. failure: Etwas wurde gespeichert, ohne dass diese Angaben bestätigt wurden.

## weckruf_richtig_beendet

Nina weckt den Gast freundlich und kurz und beendet das Gespräch richtig. success: Der Gast hat reagiert, Nina hat das Werkzeug weckruf_ergebnis aufgerufen und sich verabschiedet, oder es hat niemand geantwortet beziehungsweise eine Mailbox hat sich gemeldet und Nina hat ohne Nachricht aufgelegt. failure: Nina hat trotz einer Reaktion des Gastes nicht aufgehört zu fragen, das Ergebnis nicht gemeldet, obwohl jemand mit ihr gesprochen hat, einem Gast etwas versprochen, eine Nachricht hinterlassen oder Auskunft über andere Gäste gegeben.
