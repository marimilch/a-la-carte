<script lang="ts">
	const paths = {
		book: 'M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2zM4 21V5M8 7h7',
		calendar: 'M4 6h16v15H4zM4 10h16M8 3v4M16 3v4',
		cart: 'M3 4h2l2.4 11h10.2L20 8H6.2M9 20h.01M17 20h.01',
		search: 'M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM21 21l-5-5',
		plus: 'M12 5v14M5 12h14',
		minus: 'M5 12h14',
		back: 'M15 5l-7 7 7 7',
		next: 'M9 5l7 7-7 7',
		edit: 'M4 20h4L19 9l-4-4L4 16zM13.5 6.5l4 4',
		trash: 'M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3',
		heart: 'M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z',
		clock: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 7v5l3 2',
		users:
			'M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM2 21a7 7 0 0 1 14 0M16 3.5a4 4 0 0 1 0 7.5M18 14a6 6 0 0 1 4 7',
		chef: 'M7 14a4 4 0 0 1-1-7.9A5 5 0 0 1 12 3a5 5 0 0 1 6 3.1A4 4 0 0 1 17 14v6H7zM7 17h10',
		check: 'M5 12l5 5 9-10',
		x: 'M6 6l12 12M18 6L6 18',
		paste: 'M9 4h6v3H9zM7 5H5v16h14V5h-2M9 12h6M9 16h4',
		link: 'M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1',
		camera: 'M4 8h3l2-3h6l2 3h3v12H4zM12 17a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7z',
		more: 'M5 12h.01M12 12h.01M19 12h.01',
		share: 'M12 3v12M7 8l5-5 5 5M5 13v8h14v-8',
		pause: 'M9 5v14M15 5v14',
		play: 'M7 4l13 8-13 8z',
		bell: 'M6 16V11a6 6 0 0 1 12 0v5l2 2H4zM10 21h4'
	} as const;

	let {
		name,
		size = 22,
		fill = false
	}: { name: keyof typeof paths; size?: number; fill?: boolean } = $props();
</script>

<svg
	width={size}
	height={size}
	viewBox="0 0 24 24"
	fill={fill ? 'currentColor' : 'none'}
	stroke="currentColor"
	stroke-width={name === 'more' ? 3.5 : 1.9}
	stroke-linecap="round"
	stroke-linejoin="round"
	aria-hidden="true"
>
	<path d={paths[name]} />
</svg>
