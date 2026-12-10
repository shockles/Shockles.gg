// How a refusal names the choices it accepts: "Main Message, Warehouse High or Warehouse Higher".

export function choiceList(names) {
  return names.length > 1 ? `${names.slice(0, -1).join(', ')} or ${names.at(-1)}` : names.join('');
}
