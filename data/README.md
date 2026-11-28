# data

**Owner:** WS3 (Manuel, Rodri). The server validates every file at start.

| Folder | Content | Schema |
|---|---|---|
| `cases/urology/`, `cases/emergency/` | one JSON file per case, named `<case-id>.json` | `CaseSchema` |
| `masks/` | one JSON file per mask, named `<mask-id>.json` | `MaskSchema` |
| `eval/scenarios/` | scripted student conversations for the evaluation harness | defined by WS3 |

The medical reviewer approves each case before it is used in a demo.
