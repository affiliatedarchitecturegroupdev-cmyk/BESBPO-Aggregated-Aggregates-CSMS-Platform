const t = require("./tokens.json");
module.exports = {
  theme: {
    extend: {
      colors: {
        basalt: t.color.basalt,
        limestone: t.color.limestone,
        slate: t.color.slate,
        seam: t.color.seam,
        ochre: t.color.ochre,
        line: t.color.line,
        ok: t.color.ok,
        bad: t.color.bad,
      },
      fontFamily: { display: [t.font.display, "system-ui"], body: [t.font.body, "system-ui"], mono: [t.font.mono, "ui-monospace"] },
      borderRadius: { card: t.radius.card },
    },
    screens: { phone: { max: "760px" } },
  },
};
