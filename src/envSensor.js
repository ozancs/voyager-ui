// Humidity and pressure of a temperature sensor that measures them. Klipper keeps them on the chip's own object, not
// on [temperature_sensor <name>]: "bme280 <name>" (BME280/BMP280/BME680), "sht3x <name>", "aht10 <name>",
// "htu21d <name>".
export const ENV_CHIPS = ['bme280', 'sht3x', 'aht10', 'htu21d'];

// the object that has them, or the sensor itself when there is none (other firmwares keep them there)
export function envName(objects, obj) {
  const name = String(obj || '')
    .split(' ')
    .slice(1)
    .join(' ');
  return (name && ENV_CHIPS.map((c) => c + ' ' + name).find((o) => objects.includes(o))) || obj;
}
