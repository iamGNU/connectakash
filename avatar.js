// The portrait on the home page in 3D, with drones flying around it.
//
// The picture lies over a height map (akash-relief.webp: height, slope to the
// right and slope upwards, side by side), so he can turn a little. The drones
// are small meshes built below. Plain WebGL 1, no library.
// The <img> stays in the page and is what you see until the first frame is
// ready, and whenever this can't run: no WebGL, forced colours, a slow machine.
//
// Lengths are in picture widths: x and y start at the picture's top left
// corner, z points to the reader. All movement is worked out from the time
// alone, so any moment can be drawn on its own.
(function () {
    const box = document.querySelector(".portrait[data-relief]");
    const img = box && box.querySelector("img");
    if (!img || !window.WebGLRenderingContext || !window.ResizeObserver) return;

    const root = document.documentElement;
    const stillPlease = window.matchMedia("(prefers-reduced-motion: reduce)");
    const plainColours = window.matchMedia("(forced-colors: active)");
    const systemDark = window.matchMedia("(prefers-color-scheme: dark)");
    const force = /[?&]avatar=force\b/.test(location.search);  // for tests, see the end

    // ---------- The scene ----------
    const TAU = Math.PI * 2;
    const EYE = 2.4;                  // how far away the reader is
    const MIDDLE = [0.5, 0.42];       // the point of the picture straight in front of the reader
    const HEAD = [0.47, 0.3];
    const LAP = 15;                   // seconds for one round of the main drone
    const HOVER = 3.79;               // where it almost stops: beside him, above his hand
    const LOOK_DOWN = 0.46;           // they are seen from a little above (radians)
    const SCREEN_UP = [0, -Math.cos(LOOK_DOWN), Math.sin(LOOK_DOWN)];
    const STILL_AT = 8.6;             // the moment shown when nothing may move

    const WIDE = {
        unit: 0.15,           // size of the main drone
        reach: 0.48,          // half the width of its round, less where there is no room
        link: [1.02, 0.72],   // links form from the first distance and are solid at the second
        // The smaller drones: x, y, z, size.
        others: [[0.82, -0.1, -0.5, 0.092], [0.1, -0.02, -0.55, 0.082], [1.03, 0.27, -0.2, 0.085]],
    };
    const PHONE = {
        unit: 0.17,
        reach: 0.46,
        link: [1.02, 0.72],
        others: [[0.74, -0.075, -0.3, 0.11], [0.2, -0.04, -0.45, 0.1]],
    };

    const PAINT = {
        dark: { shell: [0.86, 0.9, 0.96], frame: [0.44, 0.5, 0.6], link: [0.42, 0.95, 0.86, 0.75], air: [0.62, 0.72, 0.8, 0.5], glow: 0.15 },
        light: { shell: [0.82, 0.86, 0.92], frame: [0.23, 0.26, 0.32], link: [0.02, 0.5, 0.45, 0.8], air: [0.42, 0.49, 0.56, 0.62], glow: 0.9 },
    };
    const TEAL = [0.3, 0.95, 0.84];
    const CORAL = [1, 0.48, 0.36];

    const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
    const ease = (from, to, v) => { const t = clamp((v - from) / (to - from), 0, 1); return t * t * (3 - 2 * t); };
    const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
    const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
    const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
    const unit = (a) => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };

    let plan = null;    // sizes and places for the current layout, see place()

    // The main drone's round is flat but seen from above: the near half is low
    // (in front of his chest), the far half high (behind his hair).
    function mainAt(t) {
        const turn = TAU * t / LAP;
        const angle = turn - 0.8 * Math.sin(turn - HOVER) + Math.PI - 0.8 * Math.sin(HOVER);
        const s = Math.sin(angle);
        const c = Math.cos(angle);
        const wide = (plan.right + plan.left) / 2 + s * (plan.right - plan.left) / 2;
        return [
            HEAD[0] + wide * s,
            0.45 + (0.235 + 0.02 * Math.sin(t * 0.23)) * c + 0.03 * s + 0.006 * Math.sin(t * 1.9),
            0.42 * c,
        ];
    }

    // Position, own axes and size of drone i (0 is the main one).
    function droneAt(i, t) {
        if (!i) {
            const h = 0.14;
            const before = mainAt(t - h);
            const now = mainAt(t);
            const after = mainAt(t + h);
            const speed = add(after, before, -1).map((v) => v / (2 * h));
            const push = add(add(after, now, -2), before).map((v) => v / (h * h));
            // Leans into the turn and a little forward.
            const up = unit(add(add(SCREEN_UP, push, 1.15), speed, 0.5));
            return pose(now, up, speed, plan.unit);
        }
        const o = plan.others[i - 1];
        const sway = (a, b) => Math.sin(t * a + b * i * 2.1);
        const at = [o[0] + 0.012 * sway(0.7, 1), o[1] + 0.01 * sway(0.93, 2), o[2] + 0.02 * sway(0.5, 3)];
        const heading = 2.2 + i * 1.7 + 0.5 * sway(0.21, 1);
        const up = unit(add(SCREEN_UP, [0.09 * sway(0.7, 2.2), 0, 0.07 * sway(0.93, 1.4)]));
        // They appear one after the other.
        return pose(at, up, [Math.sin(heading), 0, Math.cos(heading)], o[3] * ease(0, 0.9, t - 0.3 * i));
    }

    function pose(at, up, ahead, size) {
        const front = unit(add(ahead, up, -dot(ahead, up)));
        return { at, up, front, side: cross(up, front), size };
    }

    // What he looks at: 0,0 is straight at the reader.
    function lookAtDrone(t) {
        const [x, y, z] = mainAt(t);
        const seen = ease(-0.3, 0.2, z);  // not when it is behind him
        return [(x - HEAD[0]) * 2 * seen, (y - HEAD[1]) * 1.4 * seen];
    }

    // He blinks every few seconds. 0 is open, 1 is shut.
    function blinkAt(t) {
        const n = Math.floor(t / 4.3);
        const since = t - n * 4.3 - 1.2 - 2.4 * Math.abs(Math.sin(n * 7.7 + 1));
        return ease(0, 0.09, since) * (1 - ease(0.12, 0.3, since));
    }

    // ---------- Shaders ----------
    const PROJECT = `
precision highp float;
uniform vec4 uMap;
vec4 project(vec3 p) {
    float w = 1. - p.z / ${EYE.toFixed(1)};
    vec2 c = vec2(${MIDDLE});
    return vec4((p.xy - c + c * w) * uMap.xy + uMap.zw * w, -.5 * p.z, w);
}`;

    // Each point moves along the reader's line of sight to its height, so without
    // a turn the result is the picture itself, to the pixel. The turn is full in
    // the head, small in the shoulders and nothing at the bottom edge, where the
    // hand rests on the tile below.
    const FACE_VERTEX = `${PROJECT}
attribute vec2 aAt;
uniform sampler2D uRelief;
uniform vec2 uTurn;
varying vec2 vAt;
varying vec3 vPos;
varying vec2 vTurn;
void main() {
    vAt = aAt;
    float z = texture2D(uRelief, vec2(clamp(aAt.x, .004, .996) / 3., aAt.y)).r * .48 - .14;
    vec3 p = vec3(mix(aAt, vec2(${MIDDLE}), z / ${EYE.toFixed(1)}), z);
    vTurn = uTurn * (1. - .35 * smoothstep(.55, 1., aAt.y) - .65 * smoothstep(.46, .63, aAt.y));
    vec3 pivot = vec3(.462, .5, -.03);
    p -= pivot;
    vec2 s = sin(vTurn), c = cos(vTurn);
    p.xz = vec2(p.x * c.x + p.z * s.x, p.z * c.x - p.x * s.x);
    p.yz = vec2(p.y * c.y + p.z * s.y, p.z * c.y - p.y * s.y);
    vPos = p + pivot;
    gl_Position = project(vPos);
}`;

    // Eyes: q is in pixels of the 896px original, from the middle of the iris.
    // "up" and "low" are the edges of the lids, curves fitted to the picture. A
    // blink pulls the lashes down and stretches the skin above them. The irises
    // move a few pixels, less towards the lids. New picture: new numbers here.
    const FACE_PIXEL = `
precision highp float;
varying vec2 vAt;
varying vec3 vPos;
varying vec2 vTurn;
uniform sampler2D uPicture, uRelief;
uniform vec3 uLamp, uLampColour;
uniform vec2 uGaze;
uniform float uBlink;
vec2 eye(vec2 q, vec3 u0, vec3 u1, vec3 l0, vec3 l1, float end) {
    float x = q.x / 30., x3 = x * x * x;
    float up = dot(u0, vec3(1., x, x * x)) + x3 * dot(u1, vec3(1., x, x * x));
    float low = dot(l0, vec3(1., x, x * x)) + x3 * dot(l1, vec3(1., x, x * x));
    float shut = mix(up, max(up, low), uBlink * end);
    if (q.y < shut) {
        // Measured upwards the lashes are thicker where the lid is steep.
        float steep = length(vec2(1., (u0.y + 2. * u0.z * x + x * x * dot(u1, vec3(3., 4. * x, 5. * x * x))) / 30.));
        float skin = up - 7.4 * steep, lash = up - 4.2 * steep, fall = shut - up, room = lash - skin;
        if (q.y > lash + fall) q.y -= fall;
        else if (q.y > skin) q.y = skin + room * .5 * smoothstep(0., room + fall, q.y - skin) + room * .5 * smoothstep(fall, room + fall, q.y - skin);
        return q;
    }
    float inside = smoothstep(up, up + 3., q.y) * (1. - smoothstep(low - 3., low, q.y));
    return q - uGaze * inside * (1. - smoothstep(16., 27., length(q - uGaze)));
}
void main() {
    vec2 at = vAt;
    vec2 a = at * 896. - vec2(390.3, 246.5), b = at * 896. - vec2(497.7, 257.5);
    if (abs(a.y) < 34. && a.x > -30.5 && a.x < 28.6)
        at += (eye(a, vec3(-14.25, 1.37, 11.86), vec3(-1.23, 10.28, 7.22), vec3(16.06, 1.67, -4.03), vec3(.88, -2.15, 1.97),
            smoothstep(-30.5, -29., a.x)) - a) / 896.;
    else if (abs(b.y) < 34. && b.x > -18.4 && b.x < 29.2)
        at += (eye(b, vec3(-12.32, -5.04, 16.19), vec3(-21.42, 19.57, 11.1), vec3(15.37, 3.45, -6.76), vec3(16.68, -6.96, -12.5),
            smoothstep(-18.4, -17., b.x) * (1. - smoothstep(27.2, 29.2, b.x))) - b) / 896.;
    vec4 colour = texture2D(uPicture, at);
    if (colour.a < .004) discard;
    vec2 cell = vec2(clamp(vAt.x, .004, .996) / 3., vAt.y);
    vec2 n2 = vec2(texture2D(uRelief, cell + vec2(1. / 3., 0.)).r, -texture2D(uRelief, cell + vec2(2. / 3., 0.)).r + 1.) * 2. - 1.;
    vec3 n = vec3(n2, sqrt(max(.02, 1. - dot(n2, n2))));
    n = normalize(vec3(n.x + n.z * vTurn.x, n.y + n.z * vTurn.y, n.z - n.x * vTurn.x - n.y * vTurn.y));
    // The main drone is a soft lamp.
    vec3 to = uLamp - vPos;
    float far = length(to);
    to /= far;
    float lit = max(0., dot(n, to)) / (1. + 9. * far * far);
    float edge = pow(1. - n.z, 2.) * max(0., dot(n.xy, normalize(to.xy))) / (1. + 5. * far * far);
    colour.rgb += uLampColour * colour.a * (lit * (colour.rgb * 1.5 + .07) + edge * .28);
    gl_FragColor = colour;
}`;

    const DRONE_VERTEX = `${PROJECT}
attribute vec3 aAt, aNormal;
attribute float aPart;
uniform mat3 uAxes;
uniform vec3 uAt;
uniform float uSize;
varying vec3 vNormal;
varying float vPart;
void main() {
    vNormal = uAxes * aNormal;
    vPart = aPart;
    gl_Position = project(uAt + uAxes * aAt * uSize);
}`;

    const DRONE_PIXEL = `
precision highp float;
varying vec3 vNormal;
varying float vPart;
uniform vec3 uShell, uFrame;
void main() {
    vec3 n = normalize(vNormal);
    vec3 base = vPart < .5 ? uShell : vPart < 1.5 ? uFrame : vPart < 2.5 ? vec3(${TEAL}) : vec3(${CORAL});
    float sky = .5 - .5 * n.y;
    float key = max(0., dot(n, vec3(-.37, -.74, .56)));
    float shine = pow(max(0., dot(n, vec3(-.21, -.42, .88))), 30.);
    vec3 colour = base * (.3 + .26 * sky + .46 * key) + shine * .3;
    colour += vec3(${TEAL}) * .22 * pow(1. - abs(n.z), 2.5);
    if (vPart > 1.5) colour = base * (.8 + .3 * sky);
    gl_FragColor = vec4(colour, 1.);
}`;

    // Flat see-through things. vKind.x: 0 glow, 1 propeller, 2 link, 3 dot.
    const AIR_VERTEX = `${PROJECT}
attribute vec3 aAt;
attribute vec2 aSpot, aKind;
attribute vec4 aColour;
varying vec2 vSpot, vKind;
varying vec4 vColour;
varying float vDepth;
void main() {
    vSpot = aSpot;
    vKind = aKind;
    vColour = aColour;
    vDepth = aAt.z;
    gl_Position = project(aAt);
}`;

    const AIR_PIXEL = `
precision highp float;
varying vec2 vSpot, vKind;
varying vec4 vColour;
varying float vDepth;
uniform float uGlow, uFront;
void main() {
    if (vDepth * uFront < 0.) discard;
    float d = length(vSpot), a, solid = 1.;
    if (vKind.x < .5) {
        a = pow(max(0., 1. - d), 2.2);
        solid = uGlow;
    } else if (vKind.x < 1.5) {
        // Two blades, smeared by their own speed, and the ring their tips draw.
        float blade = pow(.5 + .5 * cos(2. * (atan(vSpot.y, vSpot.x) - vKind.y)), 5.);
        a = (1. - smoothstep(.93, 1., d)) * (.32 + .5 * blade * (1.1 - d) + .6 * smoothstep(.8, .95, d));
    } else if (vKind.x > 2.5) {
        a = 1. - smoothstep(.55, .95, d);
    } else {
        // A weak link breaks up into dots before it goes.
        a = 1. - abs(vSpot.y);
        a *= smoothstep(0., .25, vKind.y * 1.3 - abs(fract(vSpot.x) * 2. - 1.));
    }
    a *= vColour.a;
    gl_FragColor = vec4(vColour.rgb * a, a * solid);
}`;

    // ---------- The drone, made of simple shapes ----------
    // A corner is seven numbers: place, direction it faces, part (0 shell, 1 frame,
    // 2 front light, 3 rear light). x is to the side, y up, z ahead.
    const MOTORS = [[-0.4, 0.36], [0.4, 0.36], [-0.4, -0.36], [0.4, -0.36]];
    const BLADES = 0.255;

    function droneMesh() {
        const out = [];
        const corner = (p, n, part) => out.push(...p, ...n, part);

        // A box with round corners (roundness 1 is a ball).
        function blob(at, size, roundness, rows, part) {
            const bend = (v, e) => Math.sign(v) * Math.abs(v) ** e;
            const point = (i, j) => {
                const lat = Math.PI * (i / rows - 0.5);
                const lon = TAU * j / (rows * 2);
                const c = [Math.cos(lat), Math.sin(lat), Math.cos(lon), Math.sin(lon)];
                const f = (e) => [bend(c[0], e) * bend(c[2], e), bend(c[1], e), bend(c[0], e) * bend(c[3], e)];
                return [add(at, f(roundness).map((v, k) => v * size[k])), unit(f(2 - roundness).map((v, k) => v / size[k]))];
            };
            for (let i = 0; i < rows; i++) {
                for (let j = 0; j < rows * 2; j++) {
                    const quad = [point(i, j), point(i + 1, j), point(i + 1, j + 1), point(i, j + 1)];
                    [0, 1, 2, 0, 2, 3].forEach((k) => corner(...quad[k], part));
                }
            }
        }

        // A round bar from a to b, thicker or thinner towards the end, closed at b.
        function bar(a, b, ra, rb, sides, part) {
            const along = unit(add(b, a, -1));
            const u = unit(cross(along, Math.abs(along[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0]));
            const v = cross(along, u);
            for (let i = 0; i < sides; i++) {
                const [n, m] = [i, i + 1].map((k) => add(u.map((x) => x * Math.cos(TAU * k / sides)), v, Math.sin(TAU * k / sides)));
                const quad = [[add(a, n, ra), n], [add(b, n, rb), n], [add(b, m, rb), m], [add(a, m, ra), m]];
                [0, 1, 2, 0, 2, 3].forEach((k) => corner(...quad[k], part));
                [b, quad[1][0], quad[2][0]].forEach((p) => corner(p, along, part));
            }
        }

        blob([0, 0.02, 0], [0.17, 0.095, 0.27], 0.62, 10, 0);
        blob([0, -0.055, 0], [0.13, 0.06, 0.2], 0.62, 6, 1);   // battery underneath
        blob([0, 0.095, -0.04], [0.07, 0.035, 0.12], 0.7, 6, 1); // cover on top
        blob([0, 0.03, 0.265], [0.075, 0.03, 0.03], 0.8, 6, 2);  // front light
        blob([0, 0.03, -0.265], [0.05, 0.025, 0.025], 0.8, 6, 3); // rear light
        MOTORS.forEach(([x, z]) => {
            bar([x * 0.25, 0.02, z * 0.4], [x, 0.03, z], 0.055, 0.038, 8, 0);
            bar([x, -0.03, z], [x, 0.1, z], 0.06, 0.055, 10, 1);
            bar([x, 0, z], [x * 1.04, -0.2, z * 1.04], 0.03, 0.024, 6, 1);
        });
        return new Float32Array(out);
    }

    // ---------- WebGL ----------
    const GRID = 88;        // the picture is a sheet of 88 by 88 squares
    const CORNERS = [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]];
    // What each corner carries: [name in the shader, how many numbers].
    const SHEET_PARTS = [["aAt", 2]];
    const DRONE_PARTS = [["aAt", 3], ["aNormal", 3], ["aPart", 1]];
    const AIR_PARTS = [["aAt", 3], ["aSpot", 2], ["aKind", 2], ["aColour", 4]];
    let canvas = null;
    let gl = null;
    let face = null;        // the three programs
    let drone = null;
    let air = null;
    let buffers = {};

    // Whether it worked is asked later, so the browser can build all three
    // programs in the background.
    function program(vertex, pixel, parts) {
        const it = gl.createProgram();
        parts.forEach(([name], i) => gl.bindAttribLocation(it, i, name));
        [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, pixel]].forEach(([type, text]) => {
            const shader = gl.createShader(type);
            gl.shaderSource(shader, text);
            gl.compileShader(shader);
            gl.attachShader(it, shader);
        });
        gl.linkProgram(it);
        return { it, parts, uniform: {} };
    }

    function finish(p) {
        if (!gl.getProgramParameter(p.it, gl.LINK_STATUS)) return false;
        for (let i = gl.getProgramParameter(p.it, gl.ACTIVE_UNIFORMS) - 1; i >= 0; i--) {
            const { name } = gl.getActiveUniform(p.it, i);
            p.uniform[name] = gl.getUniformLocation(p.it, name);
        }
        return true;
    }

    function fill(name, data, target = gl.ARRAY_BUFFER) {
        buffers[name] = buffers[name] || gl.createBuffer();
        gl.bindBuffer(target, buffers[name]);
        gl.bufferData(target, data, name === "air" ? gl.DYNAMIC_DRAW : gl.STATIC_DRAW);
    }

    // Selects a program and the buffer with its corners.
    function use(p, buffer) {
        gl.useProgram(p.it);
        gl.bindBuffer(gl.ARRAY_BUFFER, buffers[buffer]);
        const stride = 4 * p.parts.reduce((sum, part) => sum + part[1], 0);
        let offset = 0;
        p.parts.forEach(([, count], i) => {
            gl.enableVertexAttribArray(i);
            gl.vertexAttribPointer(i, count, gl.FLOAT, false, stride, offset);
            offset += 4 * count;
        });
        set(p, { uMap: plan.map });
    }

    function set(p, values) {
        Object.keys(values).forEach((name) => gl[`uniform${values[name].length}fv`](p.uniform[name], values[name]));
    }

    // Place 0 is the picture of him, place 1 the height map.
    function texture(place, source) {
        gl.activeTexture(gl.TEXTURE0 + place);
        if (!gl.getParameter(gl.TEXTURE_BINDING_2D)) gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
        gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, !place);
        gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
        ["WRAP_S", "WRAP_T"].forEach((side) => gl.texParameteri(gl.TEXTURE_2D, gl["TEXTURE_" + side], gl.CLAMP_TO_EDGE));
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    }

    function buildShapes() {
        const sheet = [];
        const order = [];
        for (let y = 0; y <= GRID; y++) {
            for (let x = 0; x <= GRID; x++) {
                sheet.push(x / GRID, y / GRID);
                const i = y * (GRID + 1) + x;
                if (x < GRID && y < GRID) order.push(i, i + 1, i + GRID + 1, i + 1, i + GRID + 2, i + GRID + 1);
            }
        }
        fill("sheet", new Float32Array(sheet));
        fill("order", new Uint16Array(order), gl.ELEMENT_ARRAY_BUFFER);
        const mesh = droneMesh();
        buffers.corners = mesh.length / 7;
        fill("drone", mesh);
    }

    // The picture at the size it has on the screen, so nothing is blurred or
    // shifted, with the same soft left edge as the <img> (index.css).
    function buildPicture() {
        const small = document.createElement("canvas");
        small.width = plan.pixels[0];
        small.height = plan.pixels[1];
        const pen = small.getContext("2d");
        pen.imageSmoothingQuality = "high";
        pen.drawImage(img, 0, 0, small.width, small.height);
        const soft = pen.createLinearGradient(0, 0, small.width * 0.025, 0);
        soft.addColorStop(0, "transparent");
        soft.addColorStop(1, "#000");
        pen.globalCompositeOperation = "destination-in";
        pen.fillStyle = soft;
        pen.fillRect(0, 0, small.width, small.height);
        texture(0, small);
    }

    // ---------- Layout: where the drones may fly ----------
    let quality = 1;    // goes down when frames are slow

    // What no drone may cover: every line of text and every button near him.
    function keepClear(x, y, width) {
        const boxes = button ? [button.getBoundingClientRect()] : [];
        document.querySelectorAll(".tile-intro > *, .tile-intro .btn, .head-work > *").forEach((part) => {
            if (part.matches(".actions")) return;
            const range = document.createRange();
            range.selectNodeContents(part);
            boxes.push(...(part.matches(".btn, .role-pill") ? part : range).getClientRects());
        });
        return boxes.map((b) => [b.left - x, b.top - y, b.right - x, b.bottom - y].map((v) => v / width));
    }

    // The part of the picture a drone covers, with a little air around it.
    function outline([x, y, z], size) {
        const w = 1 - z / EYE;
        const cx = (x - MIDDLE[0]) / w + MIDDLE[0];
        const cy = (y - MIDDLE[1]) / w + MIDDLE[1];
        const half = size * 0.74 / w;
        return [cx - half, cy - half * 0.66, cx + half, cy + half * 0.66];
    }

    function place() {
        const r = img.getBoundingClientRect();
        const dpr = window.devicePixelRatio || 1;
        const snap = (v) => Math.round(v * dpr) / dpr;
        // The browser draws the <img> on whole pixels of the screen: so do we.
        const [left, top, right, bottom] = [r.left, r.top, r.right, r.bottom].map(snap);
        const width = right - left;
        const height = bottom - top;
        // Large text shrinks him on phones. Under 130px the button would cover his face.
        if (width < 130 || !img.naturalWidth) return false;

        const set = width < 250 ? PHONE : WIDE;
        const clear = keepClear(left, top, width);
        // The screen's own edges, and the page header at the top.
        const header = document.querySelector("body > header");
        const edge = [
            (4 - left) / width,
            ((header ? header.offsetHeight : 0) + 4 - top - window.scrollY) / width,
            (root.clientWidth - 4 - left) / width,
        ];
        const free = (a) => a[0] > edge[0] && a[1] > edge[1] && a[2] < edge[2] &&
            !clear.some((b) => a[0] < b[2] && a[2] > b[0] && a[1] < b[3] && a[3] > b[1]);

        // As wide a round as fits on each side.
        plan = { unit: set.unit, link: set.link, left: set.reach, right: set.reach, others: [] };
        const round = [];
        for (let t = 0; t < LAP; t += 0.2) round.push(t);
        ["left", "right"].forEach((side) => {
            const onSide = (p) => (side === "left") === (p[0] < HEAD[0]);
            while (plan[side] > 0.26 && !round.every((t) => !onSide(mainAt(t)) || free(outline(mainAt(t), plan.unit)))) plan[side] -= 0.02;
        });
        // The others move towards his head until they fit, or stay away.
        set.others.forEach((o) => {
            for (let k = 0; k <= 0.8; k += 0.1) {
                const at = [o[0] + (0.5 - o[0]) * k, o[1] + (-0.08 - o[1]) * k, o[2], o[3]];
                if (!free(outline(at, o[3] * 1.15))) continue;
                plan.others.push(at);
                return;
            }
        });

        // The canvas covers just the picture and the places drones can reach.
        const all = [[0, 0, 1, height / width]];
        round.forEach((t) => all.push(outline(mainAt(t), plan.unit * 1.2)));
        plan.others.forEach((o) => all.push(outline(o, o[3] * 1.4)));
        const reach = (i, pick) => pick(...all.map((a) => a[i]));
        // Its own corners lie on whole pixels too, or it would sit half a pixel off.
        const even = (v, round) => (dpr % 1 ? snap(v) : Math[round](v));
        const x0 = even(left + Math.max(edge[0] * width - 4, reach(0, Math.min) * width), "floor");
        const y0 = even(top + reach(1, Math.min) * width, "floor");
        const x1 = even(left + Math.min(edge[2] * width + 4, reach(2, Math.max) * width), "floor");
        const y1 = even(Math.max(bottom, top + reach(3, Math.max) * width), "ceil");

        const scale = Math.min(dpr, 2) * quality;
        const home = box.getBoundingClientRect();
        plan.pixels = [Math.round(width * scale), Math.round(height * scale)];
        // From picture widths to WebGL's -1 to 1, y upwards.
        plan.map = [2 * width / (x1 - x0), -2 * height / (y1 - y0), 2 * (left - x0) / (x1 - x0) - 1, 1 - 2 * (top - y0) / (y1 - y0)];
        plan.head = [left + HEAD[0] * width + window.scrollX, top + HEAD[1] * width + window.scrollY, width];
        canvas.style.cssText = `left:${x0 - home.left}px;top:${y0 - home.top}px;width:${x1 - x0}px;height:${y1 - y0}px`;
        const size = [Math.round((x1 - x0) * scale), Math.round((y1 - y0) * scale)];
        if (canvas.width !== size[0] || canvas.height !== size[1]) [canvas.width, canvas.height] = size;
        return true;
    }

    // ---------- Drawing one moment ----------
    function isDark() {
        return root.dataset.theme ? root.dataset.theme === "dark" : systemDark.matches;
    }

    // look: how he is turned and where his eyes point, each from about -1 to 1.
    function draw(t, turn, gaze, blink) {
        const paint = PAINT[isDark() ? "dark" : "light"];
        const drones = [droneAt(0, t)];
        plan.others.forEach((o, i) => drones.push(droneAt(i + 1, t)));

        // On the light page the main drone's dark arms get lost in front of his
        // dark hoodie: there it takes the paler colours of the dark theme.
        const [mainX, , mainZ] = drones[0].at;
        const over = isDark() ? 0 : ease(0.06, 0.2, mainX) * (1 - ease(0.66, 0.84, mainX)) * ease(0.1, 0.3, mainZ);
        const near = (name) => paint[name].map((v, i) => v + (PAINT.dark[name][i] - v) * over);

        // Everything see-through goes into one list of squares.
        const list = [];
        const square = (at, u, v, kind, value, colour, spot = (c) => c) => CORNERS.forEach((c) => {
            list.push(...add(add(at, u, c[0]), v, c[1]), ...spot(c), kind, value, ...colour);
        });
        const glow = (at, size, colour) => square(at, [size, 0, 0], [0, size, 0], 0, 0, colour);

        // Links between drones that are close enough, and a pulse handed on over them.
        const pixel = 1 / plan.head[2];
        const hop = (t % 6.4) / 0.8;
        const route = drones[3] ? [[2, 1], [1, 3], [3, 0], [0, 2], [2, 1]] : [[2, 1], [1, 0], [0, 2], [2, 1]];
        drones.forEach((a, i) => drones.slice(i + 1).forEach((b, k) => {
            const j = i + 1 + k;
            const line = add(b.at, a.at, -1);
            const length = Math.hypot(...line);
            const strength = ease(...plan.link, length) * Math.min(1, a.size * 14, b.size * 14);
            if (strength < 0.02) return;
            const along = unit(line);
            const from = add(a.at, along, a.size * 0.5);
            const to = add(b.at, along, -b.size * 0.5);
            const half = add(to, from, -1).map((v) => v / 2);
            const thick = Math.max(0.0035, 1.1 * pixel);
            const flat = Math.hypot(line[0], line[1]) || 1;
            const dots = Math.round(length * 26);
            square(add(from, half), half, [-line[1] / flat * thick, line[0] / flat * thick, 0], 2, strength,
                [...paint.link.slice(0, 3), paint.link[3] * (0.35 + 0.65 * strength)], (c) => [c[0] * dots / 2, c[1]]);
            route.forEach(([p, q], n) => {
                const way = hop - n;
                if (way < 0 || way > 1 || strength < 0.3 || Math.min(p, q) !== i || Math.max(p, q) !== j) return;
                const spot = add(from, half, 2 * (p === i ? way : 1 - way));
                glow(spot, 0.022 + 2 * pixel, [...TEAL, 0.7]);
                square(spot, [0.004 + 1.6 * pixel, 0, 0], [0, 0.004 + 1.6 * pixel, 0], 3, 0, [...paint.link.slice(0, 3), 1]);
            });
        }));

        // Propellers and lights.
        drones.forEach((d, i) => {
            const at = (x, y, z) => add(add(add(d.at, d.side, x * d.size), d.up, y * d.size), d.front, z * d.size);
            const blade = BLADES * d.size;
            MOTORS.forEach(([x, z], m) => {
                const way = m === 0 || m === 3 ? 1 : -1;
                square(at(x, 0.115, z), d.side.map((v) => v * blade), d.front.map((v) => v * blade), 1, way * (t * 9 + i + m), i ? paint.air : near("air"));
            });
            glow(at(0, 0.03, 0.31), 0.22 * d.size, [...TEAL, 0.8]);
            glow(at(0, 0.03, -0.3), 0.17 * d.size, [...CORAL, 0.7]);
        });
        fill("air", new Float32Array(list));

        gl.viewport(0, 0, canvas.width, canvas.height);
        gl.depthMask(true);
        gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
        gl.enable(gl.DEPTH_TEST);
        gl.depthFunc(gl.LEQUAL);
        gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);

        // Back to front: what is behind him, him, what is in front.
        layer(-1);

        use(face, "sheet");
        gl.enable(gl.BLEND);
        gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, buffers.order);
        gl.uniform1i(face.uniform.uRelief, 1);
        set(face, { uTurn: turn, uGaze: gaze, uBlink: [blink], uLamp: drones[0].at, uLampColour: TEAL.map((v) => v * 0.55 * ease(0, 2, t)) });
        gl.drawElements(gl.TRIANGLES, GRID * GRID * 6, gl.UNSIGNED_SHORT, 0);

        layer(1);

        function layer(side) {
            gl.disable(gl.BLEND);
            gl.depthMask(true);
            use(drone, "drone");
            set(drone, { uShell: paint.shell, uFrame: side > 0 ? near("frame") : paint.frame });
            drones.forEach((d) => {
                if (d.at[2] * side < 0 || !d.size) return;
                gl.uniformMatrix3fv(drone.uniform.uAxes, false, [...d.side, ...d.up, ...d.front]);
                set(drone, { uAt: d.at, uSize: [d.size] });
                gl.drawArrays(gl.TRIANGLES, 0, buffers.corners);
            });
            gl.enable(gl.BLEND);
            gl.depthMask(false);
            use(air, "air");
            set(air, { uGlow: [paint.glow], uFront: [side] });
            gl.drawArrays(gl.TRIANGLES, 0, list.length / 11);
            gl.depthMask(true);
        }
    }

    // ---------- Running ----------
    const TURN = [0.17, 0.075];   // furthest turn sideways and up or down (radians)
    const GAZE = [5, 2.5];        // furthest the irises move, in pixels of the 896px original
    let button = null;
    let clock = 0;
    let last = 0;
    let frame = 0;
    let shown = false;            // the canvas has taken the picture's place
    let seen = false;             // he is on the screen
    let paused = false;
    let look = [0, 0];            // where his head points
    let eyesAt = [0, 0];          // and his eyes, which are quicker
    let pointer = null;           // { x, y, at } of the mouse
    let interest = 0;             // 0 watches the drone, 1 the pointer

    const turnOf = (l) => [clamp(l[0], -1, 1) * TURN[0], clamp(l[1], -1, 1) * TURN[1]];
    const gazeOf = (l) => [clamp(l[0] * 1.6, -1, 1) * GAZE[0], clamp(l[1] * 1.6, -1, 1) * GAZE[1]];

    function show() {
        shown = true;
        box.classList.add("avatar-on");
    }

    function hide() {
        shown = false;
        box.classList.remove("avatar-on");
    }


    function tick(now) {
        frame = 0;
        const step = clamp((now - last) / 1000, 0, 0.05);
        if (step < 0.011 && shown) { frame = requestAnimationFrame(tick); return; }  // 60 a second is enough
        const ms = now - last;
        last = now;
        clock += step;

        const busy = pointer && now - pointer.at < 3500;
        interest = clamp(interest + (busy ? step : -step) * 1.6, 0, 1);
        let goal = lookAtDrone(clock);
        if (interest) {
            const [x, y, width] = plan.head;
            const to = [(pointer.x + window.scrollX - x) / width / 1.1, (pointer.y + window.scrollY - y) / width / 1.1];
            const k = ease(0, 1, interest);
            goal = goal.map((v, i) => v + (clamp(to[i], -1, 1) - v) * k);
        }
        const settle = ease(0, 1.5, clock);
        const near = (a, b, rate) => a.map((v, i) => v + (b[i] * settle - v) * (1 - Math.exp(-step * rate)));
        look = near(look, goal, 3);
        eyesAt = near(eyesAt, goal, 9);

        draw(clock, turnOf(look), gazeOf(eyesAt), blinkAt(clock));
        show();
        frame = requestAnimationFrame(tick);
        judge(ms);  // last: it may stop everything, or draw again
    }

    // Slow frames: fewer pixels first, the plain picture if that is not enough.
    let times = [];
    let slow = 0;
    function judge(ms) {
        if (force || !ms || ms > 400) return;
        times.push(ms);
        if (times.length < 50) return;
        const middle = times.sort((a, b) => a - b)[25];
        times = [];
        if (middle > 48) {
            stop();
        } else if (middle > 24 && !slow) {
            slow = middle;
            quality = 1 / clamp(window.devicePixelRatio, 1, 2);
            if (quality < 1) refresh();
        } else if (middle > slow * 0.85 && quality < 1) {
            // No help: the browser itself holds the rate down. Back to the sharp picture.
            quality = 1;
            refresh();
        }
    }

    function run() {
        const go = face && plan && !paused && seen && !document.hidden && !stillPlease.matches && !plainColours.matches;
        if (go && !frame) {
            last = performance.now();
            times = [];
            frame = requestAnimationFrame(tick);
        } else if (!go && frame) {
            cancelAnimationFrame(frame);
            frame = 0;
        }
    }

    // New sizes or colours.
    let picture = "";    // size and address of the picture in use
    function refresh() {
        if (!face) return;
        if (!place()) {
            plan = null;
            canvas.style.cssText = "";
            hide();
            run();
            return;
        }
        const now = JSON.stringify([plan.pixels, img.currentSrc]);
        if (now !== picture) buildPicture();
        picture = now;
        // Less motion, or paused on an earlier page: he stays as in the picture
        // and the drones hang around him.
        if (!shown && (paused || stillPlease.matches)) {
            clock = STILL_AT;
            show();
        }
        if (shown) draw(clock, turnOf(look), gazeOf(eyesAt), stillPlease.matches ? 0 : blinkAt(clock));
        run();
    }

    // Back to the plain picture.
    function stop() {
        hide();
        if (frame) cancelAnimationFrame(frame);
        frame = 0;
        const lose = gl && gl.getExtension("WEBGL_lose_context");
        gl = face = null;
        if (canvas) {
            canvas.removeEventListener("webglcontextlost", lost);
            canvas.remove();
        }
        if (lose) lose.loseContext();
        if (button) button.remove();
        canvas = button = null;
        buffers = {};
        picture = "";
        clock = 0;
        look = eyesAt = [0, 0];
    }

    // The browser took the graphics chip away (phones do that in the background).
    let losses = 0;
    function lost() {
        stop();
        if (++losses < 3) setTimeout(start, 1500);
    }

    // ---------- Pause button ----------
    function addButton() {
        button = document.createElement("button");
        button.type = "button";
        button.className = "avatar-pause";
        button.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path class="is-pause" d="M8 5v14M16 5v14"/><path class="is-play" d="M8 5.5v13l10.5-6.5z"/></svg>';
        button.addEventListener("click", () => {
            paused = !paused;
            try { sessionStorage.setItem("avatar-paused", paused ? "1" : ""); } catch (e) { /* storage blocked */ }
            label();
            run();
        });
        label();
        box.append(button);
    }

    function label() {
        const text = paused ? "Play the drone animation" : "Pause the drone animation";
        button.setAttribute("aria-label", text);
        button.title = text;
        button.classList.toggle("paused", paused);
    }

    // ---------- Starting ----------
    // Without a graphics chip this would be slow and warm up the machine for a
    // nicety: the plain picture is the better choice.
    const SOFTWARE = /swiftshader|llvmpipe|softpipe|software|basic render/i;

    function chipOf(gl) {
        const name = gl.getParameter(gl.RENDERER);
        const more = /^WebKit/.test(name) && gl.getExtension("WEBGL_debug_renderer_info");
        return more ? gl.getParameter(more.UNMASKED_RENDERER_WEBGL) : name;
    }

    // The first use of WebGL can block while the browser wakes the graphics chip.
    // A worker does that part, so the page doesn't notice.
    function wakeChip() {
        return new Promise((done) => {
            setTimeout(done, 3000, "");
            try {
                const code = `${chipOf}
try { postMessage(chipOf(new OffscreenCanvas(1, 1).getContext("webgl"))); } catch (e) { postMessage(""); }`;
                const link = URL.createObjectURL(new Blob([code], { type: "text/javascript" }));
                const worker = new Worker(link);
                worker.onmessage = (event) => { done(event.data); worker.terminate(); URL.revokeObjectURL(link); };
                worker.onerror = () => done("");
            } catch (e) {
                done("");
            }
        });
    }

    // Short steps with pauses in between, so the page stays quick to the touch.
    let starting = false;
    async function start() {
        if (canvas || starting || plainColours.matches) return;
        starting = true;
        const chip = await wakeChip();
        starting = false;
        if (canvas || plainColours.matches || (!force && SOFTWARE.test(chip))) return;
        const own = document.createElement("canvas");
        own.className = "avatar-canvas";
        own.setAttribute("aria-hidden", "true");
        gl = own.getContext("webgl", { antialias: true, powerPreference: "low-power", failIfMajorPerformanceCaveat: !force });
        if (!gl) return;
        canvas = own;
        if (!gl.getParameter(gl.MAX_VERTEX_TEXTURE_IMAGE_UNITS) || (!force && SOFTWARE.test(chipOf(gl)))) {
            stop();
            return;
        }
        canvas.addEventListener("webglcontextlost", lost);
        box.append(canvas);
        const pause = (ms) => new Promise((then) => setTimeout(then, ms));
        try {
            const parallel = gl.getExtension("KHR_parallel_shader_compile");
            const programs = [
                program(FACE_VERTEX, FACE_PIXEL, SHEET_PARTS),
                program(DRONE_VERTEX, DRONE_PIXEL, DRONE_PARTS),
                program(AIR_VERTEX, AIR_PIXEL, AIR_PARTS),
            ];
            const relief = new Image();
            relief.src = window.innerWidth <= 620 ? box.dataset.reliefSm : box.dataset.relief;
            await Promise.all([relief.decode(), img.decode()]);
            while (canvas === own && parallel && !programs.every((p) => gl.getProgramParameter(p.it, parallel.COMPLETION_STATUS_KHR))) await pause(30);
            if (canvas !== own) return;  // stopped meanwhile
            if (!programs.every(finish)) throw new Error("avatar: shaders");
            buildShapes();
            await pause(0);
            if (canvas !== own) return;
            texture(1, relief);
            [face, drone, air] = programs;
            if (!stillPlease.matches) addButton();
            await pause(0);
            refresh();
        } catch (e) {
            if (canvas === own) stop();
        }
    }

    // Runs after the page has loaded.
    function begin() {
        if (navigator.connection && navigator.connection.saveData && !force) return;
        const idle = window.requestIdleCallback || ((then) => setTimeout(then, 300));
        let asked = false;
        new IntersectionObserver((entries) => {
            seen = entries[entries.length - 1].isIntersecting;
            if (seen && !asked) {
                asked = true;
                setTimeout(idle, 600, start, { timeout: 3000 });
            }
            run();
        }).observe(box);
        document.addEventListener("visibilitychange", run);

        // Text that changes size moves him or leaves less room beside him.
        const sizes = new ResizeObserver(refresh);
        [root, box, document.querySelector(".tile-intro")].forEach((part) => part && sizes.observe(part));
        window.addEventListener("resize", refresh);
        img.addEventListener("load", refresh);
        new MutationObserver(refresh).observe(root, { attributeFilter: ["data-theme"] });
        systemDark.addEventListener("change", refresh);
        [stillPlease, plainColours].forEach((setting) => setting.addEventListener("change", () => {
            stop();
            start();
        }));

        window.addEventListener("pointermove", (event) => {
            if (event.pointerType !== "touch") pointer = { x: event.clientX, y: event.clientY, at: performance.now() };
        }, { passive: true });
    }

    try { paused = sessionStorage.getItem("avatar-paused") === "1"; } catch (e) { /* storage blocked */ }
    if (document.readyState === "complete") begin();
    else window.addEventListener("load", begin);

    if (force) {
        // For tests: draws the moment t (seconds) and stays there.
        window.__avatar = {
            seek(t, own = {}) {
                if (!face || !plan) return false;
                paused = true;
                run();
                clock = t;
                look = eyesAt = own.look || lookAtDrone(t);
                draw(t, turnOf(look), gazeOf(own.gaze || eyesAt), own.blink === undefined ? blinkAt(t) : own.blink);
                show();
                return true;
            },
            play() { paused = false; run(); },
            get plan() { return plan; },
            get clock() { return clock; },
            get look() { return look; },
            get canvas() { return canvas; },
        };
    }
})();
