import fs from 'fs';
import path from 'path';
import crypto from 'crypto';

import babel from '@rollup/plugin-babel';
import terser from '@rollup/plugin-terser';
import replace from '@rollup/plugin-replace';
import resolve from '@rollup/plugin-node-resolve';
import sass from 'rollup-plugin-sass';
import commonjs from '@rollup/plugin-commonjs';
import stylelint from 'rollup-plugin-stylelint';
import browsersync from 'rollup-plugin-browsersync';
import spritesmith from 'rollup-plugin-sprite';
import postcss from 'postcss';

import atImport from 'postcss-import';
import preseEnv from 'postcss-preset-env';
import postcssUrl from 'postcss-url';
import autoprefixer from 'autoprefixer';
import flexbugsFixes from 'postcss-flexbugs-fixes';

const isProd = process.env.NODE_ENV === 'production';
const isTypeScript = fs.existsSync('./src/scripts/index.ts');

const sha256 = data => crypto.createHash('sha256').update(data, 'binary').digest('hex');

export default [
	{
		input: 'src/styles/index.scss',
		output: {
			file: 'dist/app.css',
			format: 'es',
			sourcemap: true
		},
		plugins: [
			// @ts-ignore
			stylelint.default({
				include: ['src/**/*.css', 'src/**/*.scss', 'src/**/*.sass']
			}),
			sass({
				api: 'modern',
				output: 'dist/app.css',
				options: {
					loadPaths: ['node_modules', 'src/styles'],
					sourceMap: true
				},
				processor(css, id) {
					return postcss([
						atImport(),
						postcssUrl({
							url(asset) {
								const { pathname } = asset;
								const abspath = path.resolve(path.dirname(id), pathname.replace(/^[/~]/, ''));
								const basename = path.basename(abspath).replace(/[^.]+/, sha256(path.basename(abspath)));
								const destpath = path.join(__dirname, 'dist');

								if (!fs.existsSync(path.join(destpath, basename))) {
									fs.copyFileSync(abspath, path.join(destpath, basename));
								}

								return path.join('.', basename);
							}
						}),
						preseEnv({ stage: 0 }),
						flexbugsFixes(),
						autoprefixer()
					]).process(css, {
						from: id,
						to: 'dist/app.css',
						map: isProd ? false : { inline: false }
					}).then(result => result.css);
				}
			}),
			spritesmith({
				src: {
					cwd: './src/images/sprite',
					glob: '**/*.png'
				},
				target: {
					image: './dist/sprite.png',
					css: './src/styles/_sprite.scss'
				},
				cssImageRef: '../sprite.png',
				output: {
					image: './dist/sprite.png'
				}
			})
		]
	},
	{
		input: isTypeScript ? 'src/scripts/index.ts' : 'src/scripts/index.js',
		output: {
			file: 'dist/app.js',
			format: 'iife',
			sourcemap: true
		},
		plugins: [
			resolve({
				mainFields: ['jsnext:main', 'module', 'main', 'browser']
			}),
			commonjs(),
			replace({
				exclude: 'node_modules/**',
				preventAssignment: true,
				ENV: JSON.stringify(process.env.NODE_ENV || 'development')
			}),
			isTypeScript
				? babel({
						exclude: 'node_modules/**',
						extensions: ['.js', '.ts'],
						babelHelpers: 'bundled',
						presets: [
							'@babel/preset-typescript',
							'@babel/preset-env'
						]
				  })
				: babel({
						exclude: 'node_modules/**'
				  }),
			isProd
				? terser()
				: browsersync({
						host: 'localhost',
						port: 3000,
						open: 'external',
						files: ['**/*.php', '**/*.html', './dist/app.css', './dist/app.js'],
						ghostMode: {
							clicks: false,
							scroll: true,
							forms: {
								submit: true,
								inputs: true,
								toggles: true
							}
						},
						snippetOptions: {
							rule: {
								match: /<\/body>/i,
								fn: (snippet, match) => `${snippet}${match}`
							}
						},
						proxy: 'localhost'
				  })
		],
		external: 'stylelint'
	}
];
