const BASE_URL = process.env.SIGNAL_STACK_URL || "http://127.0.0.1:3000";

async function main() {
  const res = await fetch(`${BASE_URL}/api/cron/monthly-audit`, {
    method: "POST",
  });
  const json = await res.json();
  console.log(JSON.stringify(json, null, 2));
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
