# Print through the computer's own printer queue

The booth prints by handing a finished 4x6 sheet to the printer installed on the computer (CUPS on macOS, the Windows print system on Windows), not by talking to the printer through DNP's own kit. That covers DNP and Citizen printers with the same code and needs no vendor licence. The cost: the queue does not report how much ribbon is left. QuickPic only counts the sheets it printed since staff last changed the paper, once somebody has set how many a roll holds.

## Consequences

- Only a DNP or Citizen printer is chosen automatically. Any other printer has to be picked on the booth, so strips never land on an office printer.
- The 2-inch cut comes from the printer driver's paper size.
