Pod::Spec.new do |s|
  s.name           = 'CalendarCore'
  s.version        = '0.1.0'
  s.summary        = 'Photo scan, subject detection, ranking and PDF rendering for Hanhae calendar'
  s.description    = 'Local Expo module. Runs PhotoKit and Vision on device; photo originals never leave this module.'
  s.author         = 'eungil'
  s.homepage       = 'https://github.com/eungil/eungil-1'
  s.platforms      = { :ios => '16.4' }
  s.source         = { git: '' }
  s.static_framework = true
  s.swift_version  = '5.9'

  s.dependency 'ExpoModulesCore'

  s.pod_target_xcconfig = {
    'DEFINES_MODULE' => 'YES',
  }

  s.source_files = "**/*.{h,m,mm,swift,hpp,cpp}"
  s.frameworks = 'Photos', 'Vision', 'UIKit', 'ImageIO'
  s.libraries = 'sqlite3'
end
