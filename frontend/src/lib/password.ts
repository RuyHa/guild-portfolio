export function validPassword(password: string) {
  return Array.from(password).length >= 6 && !/\s/u.test(password);
}
