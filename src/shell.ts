/**
 * The `bump` command line for `args`, with each argument quoted for a POSIX shell where needed.
 * @example command(['minor', '-C', 'my repo']) //=> "bump minor -C 'my repo'"
 */
export function command(args: string[]): string {
	let quote = (arg: string) => /^[\w@%+=:,./-]+$/.test(arg) ? arg : `'${arg.replaceAll("'", `'\\''`)}'`;
	return ['bump', ...args].map(quote).join(' ');
}

/**
 * Replace the `--adopt` command of a no-tag error `message` with `args`.
 * @example adopt(message, ['minor', '-q']) //=> '…\n  bump minor -q --adopt   →   1.5.0'
 */
export function adopt(message: string, args: string[]): string {
	return message.replace(/^( {2})bump .*?(?= {3}→ {3})/m, (_, indent: string) => indent + command([...args.filter(arg => arg !== '--adopt'), '--adopt']));
}
