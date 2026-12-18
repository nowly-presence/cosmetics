const SIZE = 60;
const COLORS = ["#8b7cf0", "#41b6e6", "#ffc966"];

let clicks = 0;

cosmetic.on("zone-click", () => {
  clicks += 1;
});

cosmetic.frame((ctx, { width, height }) => {
  const rect = { x: Math.round(width / 2 - SIZE / 2), y: Math.round(height * 0.6), width: SIZE, height: SIZE };
  ctx.fillStyle = COLORS[clicks % COLORS.length];
  ctx.fillRect(rect.x, rect.y, rect.width, rect.height);
  cosmetic.zone("square", rect, "Carré de test");
});
