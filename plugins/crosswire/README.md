## Give a chord a rhythm

Put `.crosswire()` on source A. It measures the loudness of 24 bands and applies their moving envelopes to source B. The centre of the crossfader gives the strongest transfer. Move left for the original A or right for B. The wet output is mono.

Bus zero uses a saw tuned by Pitch and gated by A. For a second track, put `.wire(1)` on the carrier and `.crosswire({bus: 1})` on A. Start both together. A wire send is silent on its own unless you raise Thru. Keep both tracks enabled during export. Use a different bus for each pair. Receivers cannot feed another sidechain.

Drag the amber readouts vertically to change the formant, bus and carrier pitch. The two screens show low frequencies at the bottom and high frequencies at the top.

Try a sustained, bright chord for B. Turn Focus up to hear individual attacks or lower it for a smoother wash. Formant shifts the analysis bands without retuning the carrier.
