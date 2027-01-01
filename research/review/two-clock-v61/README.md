# Two clocks, Version 6.1 reviewer package

This package checks the Version 6.1 research checkpoint. It needs Python 3.10 or later. The full certificate also uses only the Python standard library. Figure generation is not required for the numerical checks.

```bash
python3 verify.py
```

`verify.py` runs the smoke forms of the dependent-path checker, the long-run checker and the certificate. It does not need repository credentials, production data, or the omitted Claude scripts.

The full checkpoint command in the research repository is `pnpm research:two-clock:v61`.

The Version 6.0 manuscript is not included and was not revised.
