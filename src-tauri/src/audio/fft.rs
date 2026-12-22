//! Small radix-2 FFT. No dependencies, so it is easy to test and audit.

use std::f32::consts::PI;

pub struct Fft {
    n: usize,
    cos: Vec<f32>,
    sin: Vec<f32>,
    rev: Vec<usize>,
}

impl Fft {
    /// `n` must be a power of two and at least 2.
    pub fn new(n: usize) -> Self {
        assert!(
            n >= 2 && n.is_power_of_two(),
            "FFT size must be a power of two"
        );
        let bits = n.trailing_zeros();
        let rev = (0..n)
            .map(|i| ((i as u32).reverse_bits() >> (32 - bits)) as usize)
            .collect();
        let cos = (0..n / 2)
            .map(|k| (2.0 * PI * k as f32 / n as f32).cos())
            .collect();
        let sin = (0..n / 2)
            .map(|k| -(2.0 * PI * k as f32 / n as f32).sin())
            .collect();
        Self { n, cos, sin, rev }
    }

    pub fn size(&self) -> usize {
        self.n
    }

    /// In-place forward transform of `re`/`im`, both of length `n`.
    pub fn forward(&self, re: &mut [f32], im: &mut [f32]) {
        let n = self.n;
        assert!(re.len() == n && im.len() == n, "buffer length mismatch");
        for i in 0..n {
            let j = self.rev[i];
            if j > i {
                re.swap(i, j);
                im.swap(i, j);
            }
        }
        let mut size = 2;
        while size <= n {
            let half = size / 2;
            let step = n / size;
            for start in (0..n).step_by(size) {
                for k in 0..half {
                    let (wr, wi) = (self.cos[k * step], self.sin[k * step]);
                    let a = start + k;
                    let b = a + half;
                    let tr = re[b] * wr - im[b] * wi;
                    let ti = re[b] * wi + im[b] * wr;
                    re[b] = re[a] - tr;
                    im[b] = im[a] - ti;
                    re[a] += tr;
                    im[a] += ti;
                }
            }
            size <<= 1;
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn magnitudes(signal: &[f32]) -> Vec<f32> {
        let fft = Fft::new(signal.len());
        let mut re = signal.to_vec();
        let mut im = vec![0.0; signal.len()];
        fft.forward(&mut re, &mut im);
        re.iter()
            .zip(&im)
            .map(|(r, i)| (r * r + i * i).sqrt())
            .collect()
    }

    #[test]
    fn sine_peaks_at_its_bin() {
        let n = 256;
        let signal: Vec<f32> = (0..n)
            .map(|i| (2.0 * PI * 8.0 * i as f32 / n as f32).sin())
            .collect();
        let mags = magnitudes(&signal);
        let peak = (0..n / 2)
            .max_by(|a, b| mags[*a].partial_cmp(&mags[*b]).unwrap())
            .unwrap();
        assert_eq!(peak, 8);
        assert!((mags[8] - n as f32 / 2.0).abs() < 0.01 * n as f32);
    }

    #[test]
    fn dc_signal_lands_in_bin_zero() {
        let mags = magnitudes(&vec![1.0; 64]);
        assert!((mags[0] - 64.0).abs() < 1e-3);
        assert!(mags[1..].iter().all(|m| *m < 1e-3));
    }

    #[test]
    fn matches_a_naive_dft() {
        let n = 32;
        let signal: Vec<f32> = (0..n).map(|i| ((i * 7 % 13) as f32) - 6.0).collect();
        let fast = magnitudes(&signal);
        for k in 0..n {
            let (mut re, mut im) = (0.0f32, 0.0f32);
            for (t, s) in signal.iter().enumerate() {
                let ang = -2.0 * PI * (k * t) as f32 / n as f32;
                re += s * ang.cos();
                im += s * ang.sin();
            }
            assert!(
                ((re * re + im * im).sqrt() - fast[k]).abs() < 1e-2,
                "bin {k}"
            );
        }
    }

    #[test]
    #[should_panic]
    fn rejects_non_power_of_two() {
        Fft::new(100);
    }
}
