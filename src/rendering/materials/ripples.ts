/** Procedural rain-drop ripples shared by wet materials and the SSR trace.
 * `apexRippleSlope(p, time)` returns the world-XZ slope of the water film for
 * `p` in units of the 0.35 m drop grid; deterministic in presented time. */
/** Normalised radial slope of one drop. At birth the water is flat,
 * so changing the impact position between cycles never flashes. The
 * leading wave and the tighter trailing wave share a decaying envelope. */
export function rippleSlope(radius: number, age: number) {
  if (!(age > 0 && age < 1 && radius > 0 && radius < 1.1)) return 0;
  const front = radius - age * 0.9;
  const envelope = Math.min(1, age * 18) * (1 - age) ** 2;
  const wake = Math.sin(front * 31.4) + 0.36 * Math.sin(front * 52 - age * 3);
  return wake * Math.exp(-front * front * 60) * envelope * Math.min(1, radius * 40);
}

export const RIPPLE_GLSL = /* glsl */ `
float apexHash( vec2 p ) {
	vec3 p3 = fract( vec3( p.xyx ) * 0.1031 );
	p3 += dot( p3, p3.yzx + 33.33 );
	return fract( ( p3.x + p3.y ) * p3.z );
}
float apexNoise( vec2 p ) {
	vec2 i = floor( p ), f = fract( p ), u = f * f * ( 3.0 - 2.0 * f );
	return mix( mix( apexHash( i ), apexHash( i + vec2( 1.0, 0.0 ) ), u.x ),
		mix( apexHash( i + vec2( 0.0, 1.0 ) ), apexHash( i + vec2( 1.0, 1.0 ) ), u.x ), u.y );
}
// Expanding rain-drop rings on a 0.35 m grid: world-XZ slope of the film.
vec2 apexRippleSlope( vec2 p, float time ) {
	vec2 cell = floor( p ), slope = vec2( 0.0 );
	for ( int y = -1; y <= 1; y ++ )
		for ( int x = -1; x <= 1; x ++ ) {
			vec2 c = cell + vec2( float( x ), float( y ) );
			float h = apexHash( c );
			float cycle = time * (0.8 + 0.4 * h) + h;
			float age = fract(cycle);
			// Change impact sites each cycle. Wrap the hash argument so
			// long sessions do not lose sub-cell precision.
			vec2 seed = c + mod(floor(cycle), 127.) * vec2(7.1, 2.9);
			vec2 centre = c + 0.5 + (vec2(apexHash(seed), apexHash(seed + 7.3)) - 0.5) * 0.7;
			vec2 d = p - centre;
			float r = length(d);
			if (r <= 0.0 || r >= 1.1) continue;
			float front = r - age * 0.9;
			float envelope = min(1., age * 18.) * (1. - age) * (1. - age);
			float wake = sin(front * 31.4) + .36 * sin(front * 52. - age * 3.);
			float wave = wake * exp(-front * front * 60.) * envelope * min(1., r * 40.);
			slope += d / r * wave;
		}
	return slope;
}`;
