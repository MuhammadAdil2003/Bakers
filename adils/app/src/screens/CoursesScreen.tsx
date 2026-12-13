import { Image } from 'expo-image';
import { formatCurrency } from '@/constants/currency';
import { useStripe } from '@/hooks/useAppStripe';
import {
  BookOpen,
  CheckCircle,
  ChefHat,
  GraduationCap,
  Clock,
  ExternalLink,
  FileText,
  Lock,
  Play,
  PlayCircle,
  Search,
  Star,
  Unlock,
  Video,
  X,
} from 'lucide-react-native';
import { BakeryHeader, headerIconStyle } from '@/components/BakeryHeader';
import Svg, { Circle, Path } from 'react-native-svg';
import { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Linking,
  Modal,
  Platform,
  Pressable,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { apiClient } from '../services/apiClient';
import { useAppStore } from '../store/useAppStore';

interface Lesson {
  _id: string;
  title: string;
  description?: string;
  videoUrl?: string;
  durationMinutes?: number;
}

interface CourseItem {
  _id?: string;
  id?: string;
  title: string;
  description?: string;
  courseAuthor?: string;
  instructor?: string;
  authorAvatar?: string;
  bakerTitle?: string;
  image?: string;
  thumbnail?: string;
  duration?: string;
  category?: string;
  tag?: string;
  level?: string;
  difficulty?: string;
  rating?: number;
  progress?: number;
  price?: number;
  lessons?: Lesson[];
  videoUrls?: string[];
  isEnrolled?: boolean;
  completedLessons?: string[];
}

interface CoursesScreenProps {
  /** Bumped by the parent after a payment is verified so the list re-fetches */
  refreshKey?: number;
  /** Course to open as soon as the list is loaded (e.g. tapped in the AI chat). */
  openCourseId?: string | null;
  onCourseOpened?: () => void;
}

const FALLBACK_IMAGE =
  'https://storage.googleapis.com/banani-generated-images/generated-images/8b2d4bf0-1d94-4baf-924d-f7f22fdf5729.jpg';
const FALLBACK_AVATAR =
  'https://storage.googleapis.com/banani-avatars/avatar/female/25-35/East Asian/2';
const CATEGORY_ORDER = ['All', 'Bread Basics', 'Cake Decorating', 'Cookies', 'Pastries'];
const getCategoryIcon = (category: string) => {
  const value = category.toLowerCase();
  if (value.includes('bread')) return '🍞';
  if (value.includes('cake') || value.includes('dessert')) return '🧁';
  if (value.includes('cookie')) return '🍪';
  if (value.includes('pastr')) return '🥐';
  return '';
};

function CourseWhisk() {
  return (
    <Svg width={108} height={86} viewBox="0 0 108 86" style={styles.courseWhisk}>
      <Circle cx="88" cy="12" r="3" fill="#F3D9FF" opacity={0.8} />
      <Circle cx="77" cy="5" r="2" fill="#F3D9FF" opacity={0.7} />
      <Circle cx="98" cy="24" r="2" fill="#F3D9FF" opacity={0.65} />
      <Path
        d="M57 45 C42 31 43 15 53 5 C65 16 67 31 57 45 M57 45 C49 25 54 11 67 4 C76 18 70 34 57 45 M57 45 C57 23 66 10 79 9 C83 25 72 39 57 45 M57 45 C65 25 78 19 90 22 C89 36 73 43 57 45 M57 45 C69 32 84 31 96 39 C89 51 71 50 57 45"
        fill="none"
        stroke="#F3D9FF"
        strokeWidth={2}
        strokeLinecap="round"
        strokeLinejoin="round"
        opacity={0.78}
      />
      <Path
        d="M57 45 L18 79 M54 47 L59 52 M50 51 L55 56"
        fill="none"
        stroke="#FFFFFF"
        strokeWidth={3}
        strokeLinecap="round"
        opacity={0.86}
      />
    </Svg>
  );
}

const getId = (c: CourseItem) => (c._id || c.id) as string;
const isFreeCourse = (c: CourseItem) => !c.price || c.price <= 0;
const priceLabel = (c: CourseItem) => (isFreeCourse(c) ? 'Free' : formatCurrency(Number(c.price)));
const getLessonVideoUrl = (course: CourseItem, lesson: Lesson) =>
  lesson.videoUrl || course.videoUrls?.[0] || '';

const getEmbedVideoUrl = (url?: string) => {
  if (!url) return 'https://www.youtube.com/embed/1F7v_x8F07c?autoplay=1';
  if (url.includes('youtube.com/watch?v=')) {
    const videoId = url.split('watch?v=')[1]?.split('&')[0];
    return `https://www.youtube.com/embed/${videoId}?autoplay=1`;
  }
  if (url.includes('youtu.be/')) {
    const videoId = url.split('youtu.be/')[1]?.split('?')[0];
    return `https://www.youtube.com/embed/${videoId}?autoplay=1`;
  }
  if (url.includes('youtube.com/embed/')) {
    return url;
  }
  return url;
};

const getEffectiveLessons = (course: CourseItem | null): Lesson[] => {
  if (!course) return [];
  if (course.lessons && course.lessons.length > 0) {
    return course.lessons;
  }
  const defaultVideo = (course.videoUrls && course.videoUrls[0]) || 'https://www.youtube.com/watch?v=1F7v_x8F07c';
  return [
    {
      _id: 'lesson-1',
      title: 'Introduction & Masterclass Prep',
      description: 'Learn the fundamental techniques, equipment setup, and ingredient prep for this course.',
      videoUrl: defaultVideo,
      durationMinutes: 15,
    },
    {
      _id: 'lesson-2',
      title: 'Step-by-Step Baking & Decorating',
      description: 'Comprehensive video demonstration by professional pastry chefs.',
      videoUrl: defaultVideo,
      durationMinutes: 25,
    },
    {
      _id: 'lesson-3',
      title: 'Pro Secrets, Finishing & Plating',
      description: 'Professional secrets, storage recommendations, and presentation techniques.',
      videoUrl: defaultVideo,
      durationMinutes: 20,
    },
  ];
};

export default function CoursesScreen({ refreshKey = 0, openCourseId = null, onCourseOpened }: CoursesScreenProps) {
  const setToastMessage = useAppStore((s) => s.setToastMessage);
  const { initPaymentSheet, presentPaymentSheet } = useStripe();

  // Filters
  const [categories, setCategories] = useState<string[]>(CATEGORY_ORDER);
  const [activeCategory, setActiveCategory] = useState('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');

  // Data
  const [courses, setCourses] = useState<CourseItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [purchasingId, setPurchasingId] = useState<string | null>(null);

  // Course detail modal
  const [selectedCourse, setSelectedCourse] = useState<CourseItem | null>(null);
  const [activeLesson, setActiveLesson] = useState<Lesson | null>(null);
  const [contentLoading, setContentLoading] = useState(false);
  const [activeVideoModal, setActiveVideoModal] = useState(false);
  const [playingLesson, setPlayingLesson] = useState<Lesson | null>(null);
  const selectedVideoUrl = activeLesson?.videoUrl || selectedCourse?.videoUrls?.[0] || '';

  /* ----------------------------- Data fetching ----------------------------- */

  // Dynamic categories (derived from courses the admin has published)
  useEffect(() => {
    const fetchCategories = async () => {
      try {
        const res = await apiClient.get('/courses/categories');
        const list: string[] = Array.isArray(res.data?.data) ? res.data.data : [];
        const extraCategories = [...new Set(
          list.map((category) => category.toLowerCase().startsWith('cookie') ? 'Cookies' : category)
        )].filter((category) => !CATEGORY_ORDER.includes(category));
        setCategories([...CATEGORY_ORDER, ...extraCategories]);
      } catch (err) {
        console.warn('Failed to fetch course categories', err);
      }
    };
    fetchCategories();
  }, [refreshKey]);

  // Debounce search input (400ms)
  useEffect(() => {
    const t = setTimeout(() => setDebouncedSearch(searchQuery.trim()), 400);
    return () => clearTimeout(t);
  }, [searchQuery]);

  const fetchCourses = useCallback(async () => {
    try {
      setLoading(true);
      const params: Record<string, string | number> = { limit: 50 };
      if (activeCategory !== 'All') params.category = activeCategory;
      if (debouncedSearch) params.search = debouncedSearch;

      const [coursesRes, enrollmentsRes] = await Promise.all([
        apiClient.get('/courses', { params }),
        apiClient.get('/courses/my-courses').catch(() => ({ data: { data: [] } })),
      ]);

      let fetchedCourses: CourseItem[] = [];
      if (coursesRes.data?.data?.items) fetchedCourses = coursesRes.data.data.items;
      else if (Array.isArray(coursesRes.data?.data)) fetchedCourses = coursesRes.data.data;

      // Only PAID enrollments are returned by the backend => these are unlocked
      const enrollments: any[] = Array.isArray(enrollmentsRes.data?.data) ? enrollmentsRes.data.data : [];
      const enrollmentMap = new Map(
        enrollments.map((e) => [String(e.course?._id || e.course), e])
      );

      setCourses(
        fetchedCourses.map((c) => {
          const enr: any = enrollmentMap.get(String(getId(c)));
          return {
            ...c,
            isEnrolled: !!enr,
            progress: enr ? enr.progressPercentage || 0 : 0,
            completedLessons: enr ? (enr.completedLessons || []).map(String) : [],
          };
        })
      );
    } catch (err) {
      console.warn('Failed to fetch courses', err);
      setCourses([]);
    } finally {
      setLoading(false);
    }
  }, [activeCategory, debouncedSearch]);

  useEffect(() => {
    fetchCourses();
  }, [fetchCourses, refreshKey]);

  // Open a course requested from outside (the AI chat's course card) once the list has loaded.
  useEffect(() => {
    if (!openCourseId || loading) return;
    const match = courses.find((c) => String(getId(c)) === String(openCourseId));
    if (match) {
      openCourse(match);
      onCourseOpened?.();
      return;
    }
    // Not in the current (filtered) list: load it directly.
    let cancelled = false;
    apiClient
      .get(`/courses/${openCourseId}`)
      .then((res) => {
        const course: CourseItem | undefined = res.data?.data?.course || res.data?.data;
        if (!cancelled && course && getId(course)) openCourse(course);
      })
      .catch((err) => console.warn('Could not open course from chat', err?.message))
      .finally(() => !cancelled && onCourseOpened?.());
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [openCourseId, loading, courses]);

  /* ------------------------------ Unlock helpers --------------------------- */

  const markUnlocked = (courseId: string) => {
    setCourses((prev) => prev.map((c) => (getId(c) === courseId ? { ...c, isEnrolled: true } : c)));
    setSelectedCourse((prev) => (prev && getId(prev) === courseId ? { ...prev, isEnrolled: true } : prev));
  };

  const loadCourseContent = async (course: CourseItem) => {
    const courseId = getId(course);
    try {
      setContentLoading(true);
      const res = await apiClient.get(`/courses/${courseId}/content`);
      const full = res.data?.data?.course;
      const enrollment = res.data?.data?.enrollment;
      if (full) {
        const lessons = full.lessons || course.lessons || [];
        const updatedCourse = {
          ...course,
          ...full,
          lessons,
          isEnrolled: true,
          progress: enrollment?.progressPercentage || 0,
          completedLessons: (enrollment?.completedLessons || []).map(String),
        };
        setSelectedCourse(updatedCourse);
        if (lessons.length > 0) {
          setActiveLesson(lessons[0]);
        }
      }
    } catch (err: any) {
      // 403 => still locked
      console.warn('Course content locked or unavailable', err?.response?.data?.message || err?.message);
    } finally {
      setContentLoading(false);
    }
  };

  const openCourse = (course: CourseItem) => {
    setSelectedCourse(course);
    setActiveLesson(getEffectiveLessons(course)[0] || null);
    if (course.isEnrolled) loadCourseContent(course);
  };

  /* -------------------------------- Purchase ------------------------------- */

  const handlePurchase = async (course: CourseItem) => {
    const courseId = getId(course);
    if (!courseId || purchasingId) return;

    if (course.isEnrolled) {
      openCourse(course);
      return;
    }

    try {
      setPurchasingId(courseId);

      // 1. Create (or reuse) a pending enrollment
      const enrollRes = await apiClient.post(`/courses/enroll/${courseId}`);
      const { enrollmentId, requiresPayment } = enrollRes.data?.data || {};

      // Free course => unlocked right away
      if (!requiresPayment) {
        markUnlocked(courseId);
        setToastMessage(`"${course.title}" unlocked! 🎉`);
        await fetchCourses();
        if (selectedCourse && getId(selectedCourse) === courseId) loadCourseContent(course);
        return;
      }

      // 2a. Web => Stripe hosted Checkout
      if (Platform.OS === 'web') {
        const origin = window.location.origin;
        const sessionRes = await apiClient.post('/payments/create-checkout-session', {
          metadata: { type: 'enrollment', enrollmentId },
          successUrl: `${origin}/?payment_success=true&type=enrollment&tab=courses&session_id={CHECKOUT_SESSION_ID}`,
          cancelUrl: `${origin}/?tab=courses&payment_cancelled=true`,
        });
        const url = sessionRes.data?.data?.url;
        if (url) {
          window.location.href = url;
          return;
        }
        throw new Error('Could not start Stripe checkout');
      }

      // 2b. Native => Stripe PaymentSheet
      const intentRes = await apiClient.post('/payments/create-payment-intent', {
        metadata: { type: 'enrollment', enrollmentId },
      });
      const { clientSecret, paymentIntentId } = intentRes.data?.data || {};
      if (!clientSecret) throw new Error('Missing client secret');

      const { error: initError } = await initPaymentSheet({
        merchantDisplayName: 'BakeCraft',
        paymentIntentClientSecret: clientSecret,
      } as any);
      if (initError) throw new Error(initError.message);

      const { error: paymentError } = await presentPaymentSheet();
      if (paymentError) {
        setToastMessage('Payment cancelled');
        return;
      }

      // 3. Verify with backend (unlocks even if webhook isn't configured)
      const verifyRes = await apiClient.post('/payments/verify', { paymentIntentId });
      if (verifyRes.data?.data?.paid) {
        markUnlocked(courseId);
        setToastMessage(`"${course.title}" unlocked! 🎉`);
        await fetchCourses();
        loadCourseContent(course);
      } else {
        setToastMessage('Payment is still processing…');
      }
    } catch (err: any) {
      const msg = err?.response?.data?.message || err?.message || 'Purchase failed';
      if (/already own/i.test(msg)) {
        markUnlocked(courseId);
        fetchCourses();
      }
      console.warn('Course purchase failed:', msg);
      setToastMessage(msg);
    } finally {
      setPurchasingId(null);
    }
  };

  /* --------------------------------- Lessons ------------------------------- */

  const handleLessonPress = async (lesson: Lesson) => {
    if (!selectedCourse) return;
    if (!selectedCourse.isEnrolled) {
      setToastMessage('🔒 Unlock this course to watch lessons');
      return;
    }

    setActiveLesson(lesson);
    if (!getLessonVideoUrl(selectedCourse, lesson)) {
      setToastMessage('Lesson outline selected; video is coming soon.');
      return;
    }

    setPlayingLesson(lesson);
    setActiveVideoModal(true);

    // Mark lesson complete & update progress
    const courseId = getId(selectedCourse);
    if (!selectedCourse.completedLessons?.includes(String(lesson._id))) {
      try {
        const res = await apiClient.post(`/courses/${courseId}/lessons/complete`, { lessonId: lesson._id });
        const enr = res.data?.data;
        if (enr) {
          const completed = (enr.completedLessons || []).map(String);
          const progress = enr.progressPercentage || 0;
          setSelectedCourse((prev) => (prev ? { ...prev, completedLessons: completed, progress } : prev));
          setCourses((prev) => prev.map((c) => (getId(c) === courseId ? { ...c, progress } : c)));
        }
      } catch (err) {
        console.warn('Failed to update lesson progress', err);
      }
    }
  };

  const featuredCourse = courses[0];
  const popularCourses = courses.slice(1);

  /* ---------------------------------- UI ----------------------------------- */

  const renderLockOverlay = (course: CourseItem) =>
    course.isEnrolled ? (
      <View style={styles.ownedBadge}>
        <Unlock size={11} color="#ffffff" />
        <Text style={styles.ownedBadgeText}>Unlocked</Text>
      </View>
    ) : (
      <View style={styles.lockedBadge}>
        <Lock size={10} color="#ffffff" />
        <View style={styles.pricePill}>
          <Text style={styles.pricePillText}>{priceLabel(course)}</Text>
        </View>
      </View>
    );

  const renderCardFooter = (course: CourseItem) => {
    const busy = purchasingId === getId(course);
    return (
      <View style={styles.cardFooter}>
        {course.isEnrolled && (
          <View style={styles.progressContainer}>
            <View style={styles.progressBarBg}>
              <View style={[styles.progressBarFill, { width: `${course.progress || 0}%` }]} />
            </View>
            <Text style={styles.progressText}>{course.progress || 0}%</Text>
          </View>
        )}
        <Pressable
          onPress={() => handlePurchase(course)}
          style={[styles.buyBtn, busy && { opacity: 0.7 }]}
          disabled={busy}
        >
          {busy ? (
            <ActivityIndicator size="small" color="#ffffff" />
          ) : (
            <>
              {course.isEnrolled ? (
                <Play size={12} color="#ffffff" fill="#ffffff" />
              ) : (
                <Lock size={11} color="#ffffff" />
              )}
              <Text style={styles.buyBtnText}>
                {course.isEnrolled
                  ? 'Continue'
                  : isFreeCourse(course)
                    ? 'Start Free'
                    : `Start Course · ${priceLabel(course)}`}
              </Text>
            </>
          )}
        </Pressable>
      </View>
    );
  };

  return (
    <SafeAreaView style={styles.container}>
      <ScrollView
        contentContainerStyle={styles.scrollContainer}
        bounces={true}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        <BakeryHeader
          eyebrow="Bake like a pro"
          title="Courses"
          subtitle="Learn from expert home bakers"
          style={styles.courseBanner}
          left={<ChefHat size={28} color="#ffffff" strokeWidth={1.7} />}
          right={
            <View style={styles.courseBannerArt}>
              <CourseWhisk />
              <View style={[headerIconStyle, styles.courseHeaderIcon]}>
                <GraduationCap size={20} color="#ffffff" />
              </View>
            </View>
          }
        >
          {/* Search Bar */}
          <View style={styles.searchBar}>
            <Search size={20} color="#7046A5" />
            <TextInput
              style={styles.searchInput}
              placeholder="Search courses, chefs, topics..."
              placeholderTextColor="#81778E"
              value={searchQuery}
              onChangeText={setSearchQuery}
              returnKeyType="search"
              autoCorrect={false}
            />
            {searchQuery.length > 0 && (
              <Pressable onPress={() => setSearchQuery('')} hitSlop={10} style={styles.clearBtn}>
                <X size={14} color="#ffffff" />
              </Pressable>
            )}
          </View>
        </BakeryHeader>

        {/* Content Body */}
        <View style={styles.contentBody}>
          {/* Dynamic Category Selector */}
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.categoriesContainer}
          >
            {categories.map((cat) => {
              const isActive = activeCategory === cat;
              return (
                <Pressable
                  key={cat}
                  onPress={() => setActiveCategory(cat)}
                  style={[
                    styles.categoryPill,
                    {
                      backgroundColor: isActive ? '#7046A5' : '#ffffff',
                      borderColor: isActive ? '#7046A5' : '#EEE8F5',
                      borderWidth: 1,
                    },
                  ]}
                >
                  {getCategoryIcon(cat) ? (
                    <Text style={[styles.categoryEmoji, isActive && styles.categoryEmojiActive]}>
                      {getCategoryIcon(cat)}
                    </Text>
                  ) : null}
                  <Text style={[styles.categoryText, { color: isActive ? '#ffffff' : '#292536' }]}>
                    {cat}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>

          {loading ? (
            <ActivityIndicator size="large" color="#7046A5" style={{ marginVertical: 40 }} />
          ) : courses.length === 0 ? (
            <View style={styles.emptyState}>
              <BookOpen size={40} color="#B995D7" />
              <Text style={styles.emptyTitle}>No courses found</Text>
              <Text style={styles.emptySubtitle}>
                {debouncedSearch
                  ? `Nothing matches "${debouncedSearch}". Try another keyword.`
                  : 'No courses in this category yet.'}
              </Text>
            </View>
          ) : (
            <>
              {debouncedSearch.length > 0 && (
                <Text style={styles.resultsText}>
                  {courses.length} result{courses.length === 1 ? '' : 's'} for "{debouncedSearch}"
                </Text>
              )}

              {/* Featured Course */}
              {featuredCourse && (
                <>
                  <View style={styles.sectionHeaderRow}>
                    <Text style={styles.sectionTitle}>Featured Courses</Text>
                    <Pressable
                      style={styles.playLinkRow}
                      onPress={() => {
                        setActiveCategory('All');
                        setSearchQuery('');
                      }}
                    >
                      <Text style={styles.playLinkText}>View All</Text>
                      <Play size={12} color="#7046A5" fill="#7046A5" style={styles.playIcon} />
                    </Pressable>
                  </View>

                  <View style={styles.featuredCard}>
                    <Pressable
                      style={styles.featuredImageContainer}
                      onPress={() => openCourse(featuredCourse)}
                    >
                      <Image
                        source={featuredCourse.image || featuredCourse.thumbnail || FALLBACK_IMAGE}
                        style={styles.featuredImage}
                        contentFit="cover"
                      />
                      {renderLockOverlay(featuredCourse)}
                      <View style={styles.ratingBadge}>
                        <Star size={12} color="#F1AB38" fill="#F1AB38" />
                        <Text style={styles.ratingText}>{featuredCourse.rating || 4.9}</Text>
                      </View>
                    </Pressable>

                    <View style={styles.featuredDetails}>
                      <View style={styles.featuredTopRow}>
                        <Text style={styles.featuredLevel} numberOfLines={1}>
                          {featuredCourse.difficulty || featuredCourse.level || featuredCourse.category || 'All levels'}
                        </Text>
                        <BookOpen size={15} color="#9E55E8" />
                      </View>
                      <Pressable onPress={() => openCourse(featuredCourse)}>
                        <Text style={styles.featuredTitle} numberOfLines={2}>
                          {featuredCourse.title}
                        </Text>
                        <Text style={styles.courseAuthor} numberOfLines={1}>
                          {featuredCourse.category || featuredCourse.tag || 'Baking'}
                        </Text>
                      </Pressable>

                      <View style={styles.courseStats}>
                        <View style={styles.timeRow}>
                          <Star size={13} color="#F1AB38" fill="#F1AB38" />
                          <Text style={styles.timeText}>{featuredCourse.rating || 4.9}</Text>
                        </View>
                        <View style={styles.timeRow}>
                          <Clock size={12} color="#756390" style={styles.clockIcon} />
                          <Text style={styles.timeText}>{featuredCourse.duration || '2 hrs'}</Text>
                        </View>
                        {!!featuredCourse.lessons?.length && (
                          <View style={styles.timeRow}>
                            <BookOpen size={12} color="#756390" />
                            <Text style={styles.timeText}>{featuredCourse.lessons.length} lessons</Text>
                          </View>
                        )}
                      </View>

                      <View style={styles.featuredInstructor}>
                        <Image
                          source={featuredCourse.authorAvatar || FALLBACK_AVATAR}
                          style={styles.featuredAvatar}
                          contentFit="cover"
                        />
                        <View style={styles.featuredInstructorText}>
                          <Text style={styles.featuredInstructorName} numberOfLines={1}>
                            {featuredCourse.courseAuthor || featuredCourse.instructor || 'Expert Baker'}
                          </Text>
                          <Text style={styles.featuredInstructorRole} numberOfLines={1}>
                            {featuredCourse.bakerTitle || 'Baking Instructor'}
                          </Text>
                        </View>
                      </View>

                      {renderCardFooter(featuredCourse)}
                    </View>
                  </View>
                </>
              )}

              {/* Other Courses */}
              {popularCourses.length > 0 && (
                <View style={[styles.sectionHeaderRow, { marginTop: 8 }]}>
                  <Text style={styles.sectionTitle}>{debouncedSearch ? 'More Results' : 'Popular Courses'}</Text>
                  <Text style={styles.viewAllText}>{popularCourses.length} courses</Text>
                </View>
              )}

              <View style={styles.popularGrid}>
                {popularCourses.map((course, idx) => (
                  <Pressable
                    key={getId(course) || idx}
                    style={styles.popularCard}
                    onPress={() => openCourse(course)}
                  >
                    <View style={styles.popularImageContainer}>
                      <Image
                        source={course.image || course.thumbnail || FALLBACK_IMAGE}
                        style={styles.featuredImage}
                        contentFit="cover"
                      />
                      {renderLockOverlay(course)}
                      <View style={styles.ratingBadge}>
                        <Star size={12} color="#F1AB38" fill="#F1AB38" />
                        <Text style={styles.ratingText}>{course.rating || 4.8}</Text>
                      </View>
                    </View>
                    <View style={styles.popularCardDetails}>
                      <View style={styles.popularLevel}>
                        <Text style={styles.popularLevelText} numberOfLines={1}>
                          {course.difficulty || course.level || course.category || 'Baking'}
                        </Text>
                      </View>
                      <Text style={styles.popularCourseTitle} numberOfLines={2}>{course.title}</Text>
                      <View style={styles.courseStats}>
                        <View style={styles.timeRow}>
                          <Star size={12} color="#F1AB38" fill="#F1AB38" />
                          <Text style={styles.timeText}>{course.rating || 4.8}</Text>
                        </View>
                        <View style={styles.timeRow}>
                          <Clock size={12} color="#756390" />
                          <Text style={styles.timeText}>{course.duration || '2 hrs'}</Text>
                        </View>
                        {!!course.lessons?.length && (
                          <View style={styles.timeRow}>
                            <BookOpen size={11} color="#756390" />
                            <Text style={styles.timeText}>{course.lessons.length}</Text>
                          </View>
                        )}
                      </View>
                      <View style={styles.popularInstructor}>
                        <Image
                          source={course.authorAvatar || FALLBACK_AVATAR}
                          style={styles.popularAvatar}
                          contentFit="cover"
                        />
                        <Text style={styles.popularInstructorName} numberOfLines={1}>
                          {course.courseAuthor || course.instructor || 'Pastry Chef'}
                        </Text>
                      </View>
                      {renderCardFooter(course)}
                    </View>
                  </Pressable>
                ))}
              </View>
            </>
          )}
        </View>
      </ScrollView>

      {/* ------------------------- Course Detail Modal ------------------------- */}
      <Modal
        visible={!!selectedCourse}
        animationType="slide"
        transparent
        onRequestClose={() => setSelectedCourse(null)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalSheet}>
            {selectedCourse && (
              <>
                <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 110 }}>
                  <View style={styles.modalHero}>
                    <Image
                      source={selectedCourse.image || selectedCourse.thumbnail || FALLBACK_IMAGE}
                      style={styles.featuredImage}
                      contentFit="cover"
                    />
                    <View style={styles.modalHeroScrim} />
                    <Pressable style={styles.modalClose} onPress={() => setSelectedCourse(null)} hitSlop={10}>
                      <X size={18} color="#292536" />
                    </Pressable>
                    <View style={styles.modalHeroBadge}>
                      {selectedCourse.isEnrolled ? (
                        <>
                          <Unlock size={12} color="#ffffff" />
                          <Text style={styles.ownedBadgeText}>You own this course</Text>
                        </>
                      ) : (
                        <>
                          <Lock size={12} color="#ffffff" />
                          <Text style={styles.ownedBadgeText}>Locked · {priceLabel(selectedCourse)}</Text>
                        </>
                      )}
                    </View>
                  </View>

                  <View style={styles.modalBody}>
                    <View style={styles.tagPill}>
                      <Text style={styles.tagPillText}>{selectedCourse.category || 'Masterclass'}</Text>
                    </View>
                    <Text style={styles.modalTitle}>{selectedCourse.title}</Text>

                    <View style={styles.authorRow}>
                      <Image
                        source={selectedCourse.authorAvatar || FALLBACK_AVATAR}
                        style={styles.authorAvatar}
                        contentFit="cover"
                      />
                      <Text style={styles.authorName}>
                        {selectedCourse.courseAuthor || selectedCourse.instructor || 'Chef Master'}
                      </Text>
                    </View>

                    <View style={styles.statsRow}>
                      <View style={styles.statItem}>
                        <Star size={14} color="#F1AB38" fill="#F1AB38" />
                        <Text style={styles.statText}>{selectedCourse.rating || 4.9}</Text>
                      </View>
                      <View style={styles.statItem}>
                        <Clock size={14} color="#7046A5" />
                        <Text style={styles.statText}>{selectedCourse.duration || '2 hrs'}</Text>
                      </View>
                      <View style={styles.statItem}>
                        <BookOpen size={14} color="#7046A5" />
                        <Text style={styles.statText}>{selectedCourse.lessons?.length || 0} lessons</Text>
                      </View>
                    </View>

                    {selectedCourse.isEnrolled && (
                      <View style={{ marginBottom: 20 }}>
                        <View style={[styles.progressContainer, { marginBottom: 16 }]}>
                          <View style={styles.progressBarBg}>
                            <View
                              style={[styles.progressBarFill, { width: `${selectedCourse.progress || 0}%` }]}
                            />
                          </View>
                          <Text style={[styles.progressText, { width: 34 }]}>{selectedCourse.progress || 0}%</Text>
                        </View>

                        {/* Interactive Tutorial Player & Video Link Card */}
                        <View style={styles.tutorialPlayerContainer}>
                          <View style={styles.tutorialPlayerHeader}>
                            <Video size={16} color="#ffffff" />
                            <Text style={styles.tutorialPlayerHeaderText}>
                              Active Lesson: {activeLesson ? activeLesson.title : 'Lesson 1'}
                            </Text>
                          </View>

                          <View style={styles.tutorialPlayerBody}>
                            <Text style={styles.tutorialLessonTitle}>
                              {activeLesson ? activeLesson.title : selectedCourse.title}
                            </Text>
                            <Text style={styles.tutorialLessonDesc}>
                              {activeLesson?.description || selectedCourse.description || 'Watch step-by-step masterclass video demonstration by expert pastry chefs.'}
                            </Text>

                            {/* Tutorial Link Box */}
                            <View style={styles.linkBox}>
                              {selectedVideoUrl ? (
                                <ExternalLink size={14} color="#7046A5" />
                              ) : (
                                <FileText size={14} color="#7046A5" />
                              )}
                              <Text style={styles.linkText} numberOfLines={1}>
                                {selectedVideoUrl || 'Lesson outline · video coming soon'}
                              </Text>
                            </View>

                            {selectedVideoUrl ? (
                              <Pressable
                                style={styles.watchNowBtn}
                                onPress={() => {
                                  const lessonsList = getEffectiveLessons(selectedCourse);
                                  const targetLesson = activeLesson || lessonsList[0];
                                  if (targetLesson) handleLessonPress(targetLesson);
                                }}
                              >
                                <Play size={16} color="#ffffff" fill="#ffffff" />
                                <Text style={styles.watchNowBtnText}>Watch Tutorial Video</Text>
                              </Pressable>
                            ) : (
                              <View style={[styles.watchNowBtn, { backgroundColor: '#EEE8F5' }]}>
                                <FileText size={16} color="#7046A5" />
                                <Text style={[styles.watchNowBtnText, { color: '#7046A5' }]}>
                                  Study the lesson outline
                                </Text>
                              </View>
                            )}
                          </View>
                        </View>
                      </View>
                    )}

                    {!!selectedCourse.description && (
                      <>
                        <Text style={styles.modalSectionTitle}>About this course</Text>
                        <Text style={styles.modalDescription}>{selectedCourse.description}</Text>
                      </>
                    )}

                    <Text style={styles.modalSectionTitle}>Curriculum & Lessons</Text>
                    {contentLoading ? (
                      <ActivityIndicator color="#7046A5" style={{ marginVertical: 16 }} />
                    ) : (
                      getEffectiveLessons(selectedCourse).map((lesson, i) => {
                        const done = selectedCourse.completedLessons?.includes(String(lesson._id));
                        const locked = !selectedCourse.isEnrolled;
                        const isCurrentActive = activeLesson && String(activeLesson._id) === String(lesson._id);
                        const lessonVideoUrl = getLessonVideoUrl(selectedCourse, lesson);

                        return (
                          <Pressable
                            key={lesson._id || i}
                            style={[
                              styles.lessonRow,
                              locked && { opacity: 0.75 },
                              isCurrentActive && { backgroundColor: '#EEE8F5', borderRadius: 12, borderBottomWidth: 0, paddingHorizontal: 8 }
                            ]}
                            onPress={() => handleLessonPress(lesson)}
                          >
                            <View
                              style={[
                                styles.lessonIndex,
                                done && { backgroundColor: '#e8f7ec' },
                                locked && { backgroundColor: '#EEE8F5' },
                                isCurrentActive && { backgroundColor: '#7046A5' }
                              ]}
                            >
                              {locked ? (
                                <Lock size={14} color="#81778E" />
                              ) : done ? (
                                <CheckCircle size={16} color="#2E9E5B" />
                              ) : (
                                <PlayCircle size={16} color={isCurrentActive ? '#ffffff' : '#7046A5'} />
                              )}
                            </View>
                            <View style={{ flex: 1 }}>
                              <Text style={[styles.lessonTitle, isCurrentActive && { color: '#7046A5', fontWeight: '700' }]} numberOfLines={1}>
                                {i + 1}. {lesson.title}
                              </Text>
                              <Text style={styles.lessonMeta}>
                                {lesson.durationMinutes || 15} min{locked ? ' · Locked' : done ? ' · Completed' : lessonVideoUrl ? ' · Tap to Watch' : ' · Outline available'}
                              </Text>
                            </View>
                            {!locked && (
                              <View style={styles.watchPill}>
                                {lessonVideoUrl ? (
                                  <Play size={10} color="#7046A5" fill="#7046A5" />
                                ) : (
                                  <FileText size={10} color="#7046A5" />
                                )}
                                <Text style={styles.watchPillText}>{lessonVideoUrl ? 'Watch' : 'Outline'}</Text>
                              </View>
                            )}
                          </Pressable>
                        );
                      })
                    )}
                  </View>
                </ScrollView>

                {/* Sticky CTA */}
                <View style={styles.modalFooter}>
                  {selectedCourse.isEnrolled ? (
                    <Pressable
                      style={styles.ctaBtn}
                      onPress={() => {
                        const effectiveList = getEffectiveLessons(selectedCourse);
                        const next =
                          effectiveList.find(
                            (l) => !selectedCourse.completedLessons?.includes(String(l._id))
                          ) || effectiveList[0];
                        if (next) handleLessonPress(next);
                      }}
                    >
                      <Play size={16} color="#ffffff" fill="#ffffff" />
                      <Text style={styles.ctaBtnText}>Continue Learning</Text>
                    </Pressable>
                  ) : (
                    <Pressable
                      style={[styles.ctaBtn, purchasingId === getId(selectedCourse) && { opacity: 0.7 }]}
                      onPress={() => handlePurchase(selectedCourse)}
                      disabled={purchasingId === getId(selectedCourse)}
                    >
                      {purchasingId === getId(selectedCourse) ? (
                        <ActivityIndicator color="#ffffff" />
                      ) : (
                        <>
                          <Unlock size={16} color="#ffffff" />
                          <Text style={styles.ctaBtnText}>
                            {isFreeCourse(selectedCourse)
                              ? 'Unlock for Free'
                              : `Unlock Course · ${priceLabel(selectedCourse)}`}
                          </Text>
                        </>
                      )}
                    </Pressable>
                  )}
                </View>
              </>
            )}
          </View>
        </View>
      </Modal>

      {/* ------------------------- In-App Video Tutorial Modal ------------------------- */}
      <Modal
        visible={activeVideoModal}
        animationType="fade"
        transparent
        onRequestClose={() => setActiveVideoModal(false)}
      >
        <View style={styles.videoModalBackdrop}>
          <View style={styles.videoModalCard}>
            {/* Header */}
            <View style={styles.videoModalHeader}>
              <View style={{ flex: 1 }}>
                <Text style={styles.videoModalTag}>Masterclass Video Tutorial</Text>
                <Text style={styles.videoModalTitle} numberOfLines={1}>
                  {playingLesson ? playingLesson.title : selectedCourse?.title}
                </Text>
              </View>
              <Pressable style={styles.videoModalClose} onPress={() => setActiveVideoModal(false)} hitSlop={10}>
                <X size={18} color="#ffffff" />
              </Pressable>
            </View>

            {/* Embedded Video Player Frame */}
            <View style={styles.videoFrameContainer}>
              {Platform.OS === 'web' ? (
                <iframe
                  src={getEmbedVideoUrl(playingLesson?.videoUrl || selectedCourse?.videoUrls?.[0])}
                  style={{ width: '100%', height: '100%', border: 'none', borderRadius: 16 }}
                  allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                  allowFullScreen
                />
              ) : (
                <View style={styles.nativeVideoPlaceholder}>
                  <PlayCircle size={54} color="#ffffff" />
                  <Text style={styles.nativeVideoText}>Playing: {playingLesson?.title}</Text>
                  <Pressable
                    style={styles.openExternalBtn}
                    onPress={() => {
                      const url = playingLesson?.videoUrl || selectedCourse?.videoUrls?.[0] || 'https://www.youtube.com/watch?v=1F7v_x8F07c';
                      Linking.openURL(url);
                    }}
                  >
                    <ExternalLink size={14} color="#7046A5" />
                    <Text style={styles.openExternalText}>Open Stream in Browser</Text>
                  </Pressable>
                </View>
              )}
            </View>

            {/* Lesson Info & Next Button */}
            <View style={styles.videoModalFooter}>
              <Text style={styles.videoModalDesc} numberOfLines={2}>
                {playingLesson?.description || selectedCourse?.description || 'Step-by-step masterclass tutorial.'}
              </Text>

              <View style={styles.videoActionRow}>
                <Pressable
                  style={styles.nextLessonBtn}
                  onPress={() => {
                    if (!selectedCourse || !selectedCourse.lessons) return;
                    const currentIndex = selectedCourse.lessons.findIndex(l => String(l._id) === String(playingLesson?._id));
                    const nextLesson = selectedCourse.lessons[currentIndex + 1] || selectedCourse.lessons[0];
                    if (nextLesson) handleLessonPress(nextLesson);
                  }}
                >
                  <Play size={14} color="#ffffff" fill="#ffffff" />
                  <Text style={styles.nextLessonBtnText}>Next Lesson</Text>
                </Pressable>

                <Pressable
                  style={styles.doneVideoBtn}
                  onPress={() => setActiveVideoModal(false)}
                >
                  <CheckCircle size={14} color="#2E9E5B" />
                  <Text style={styles.doneVideoBtnText}>Close Player</Text>
                </Pressable>
              </View>
            </View>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#FAF8FC',
  },
  scrollContainer: {
    flexGrow: 1,
    width: '100%',
    paddingBottom: 120,
  },
  courseBanner: {
    paddingTop: 8,
    paddingBottom: 24,
  },
  courseBannerArt: {
    width: 82,
    height: 62,
    position: 'relative',
    alignItems: 'flex-end',
    justifyContent: 'center',
  },
  courseWhisk: {
    position: 'absolute',
    right: 12,
    top: -17,
    transform: [{ rotate: '10deg' }],
  },
  courseHeaderIcon: {
    zIndex: 1,
  },
  header: {
    backgroundColor: '#7046A5',
    paddingTop: 34,
    paddingBottom: 18,
    borderTopLeftRadius: 16,
    borderTopRightRadius: 16,
    borderBottomLeftRadius: 28,
    borderBottomRightRadius: 28,
    marginBottom: 14,
    overflow: 'hidden',
    position: 'relative',
  },
  headerWatermark: {
    position: 'absolute',
    top: -8,
    right: 18,
    opacity: 0.18,
  },
  titleRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 20,
    marginBottom: 17,
  },
  headerTitle: {
    fontSize: 26,
    fontWeight: '700',
    color: '#ffffff',
    fontFamily: 'serif',
  },
  headerSubtitle: {
    fontSize: 15,
    color: '#EEE8F5',
    fontFamily: 'serif',
    marginTop: 4,
  },
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#ffffff',
    borderRadius: 28,
    paddingHorizontal: 16,
    height: 46,
    gap: 10,
    borderWidth: 1,
    borderColor: '#E8E2ED',
    shadowColor: '#241a32',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.06,
    shadowRadius: 5,
    elevation: 2,
  },
  searchInput: {
    flex: 1,
    fontSize: 15,
    color: '#292536',
    fontFamily: 'serif',
    height: '100%',
    outlineStyle: 'none',
  } as any,
  clearBtn: {
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: '#7046A5',
    alignItems: 'center',
    justifyContent: 'center',
  },
  contentBody: {
    paddingHorizontal: 18,
    paddingTop: 6,
  },
  categoriesContainer: {
    gap: 8,
    marginTop: 1,
    marginBottom: 20,
    alignItems: 'center',
  },
  categoryPill: {
    flexDirection: 'row',
    gap: 5,
    paddingHorizontal: 18,
    paddingVertical: 8,
    borderRadius: 22,
    marginRight: 8,
    justifyContent: 'center',
    alignItems: 'center',
  },
  categoryText: {
    fontSize: 15,
    fontWeight: '600',
    fontFamily: 'serif',
  },
  categoryEmoji: {
    fontSize: 13,
  },
  categoryEmojiActive: {
    opacity: 0.95,
  },
  resultsText: {
    fontSize: 12,
    color: '#756390',
    fontFamily: 'serif',
    marginBottom: 12,
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  sectionTitle: {
    fontSize: 20,
    fontWeight: '700',
    color: '#292536',
    fontFamily: 'serif',
  },
  playLinkRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  playIcon: {
    marginTop: 1,
  },
  playLinkText: {
    color: '#7046A5',
    fontSize: 14,
    fontWeight: '700',
    fontFamily: 'serif',
  },
  viewAllText: {
    color: '#7046A5',
    fontSize: 12,
    fontWeight: '700',
    fontFamily: 'serif',
  },
  featuredCard: {
    flexDirection: 'row',
    backgroundColor: '#ffffff',
    borderRadius: 18,
    borderWidth: 1,
    borderColor: '#EEE8F5',
    overflow: 'hidden',
    marginBottom: 20,
    shadowColor: '#7046A5',
    shadowOffset: { width: 0, height: 5 },
    shadowOpacity: 0.08,
    shadowRadius: 12,
    elevation: 3,
    height: 220,
  },
  featuredImageContainer: {
    width: '42%',
    height: 220,
    position: 'relative',
    backgroundColor: '#EEE8F5',
  },
  featuredDetails: {
    flex: 1,
    justifyContent: 'space-between',
    padding: 12,
    gap: 8,
  },
  featuredTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 5,
  },
  featuredLevel: {
    flexShrink: 1,
    color: '#7046A5',
    fontSize: 10,
    fontWeight: '700',
    backgroundColor: '#F1E9FB',
    borderRadius: 10,
    paddingHorizontal: 8,
    paddingVertical: 4,
    overflow: 'hidden',
  },
  featuredTitle: {
    color: '#3A275C',
    fontSize: 16,
    lineHeight: 19,
    fontWeight: '800',
    fontFamily: 'serif',
    marginTop: 3,
  },
  courseStats: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 10,
  },
  featuredInstructor: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  featuredAvatar: {
    width: 30,
    height: 30,
    borderRadius: 15,
  },
  featuredInstructorText: {
    flex: 1,
  },
  featuredInstructorName: {
    color: '#3A275C',
    fontSize: 11,
    fontWeight: '700',
    fontFamily: 'serif',
  },
  featuredInstructorRole: {
    color: '#817B8D',
    fontSize: 9,
    marginTop: 1,
  },
  featuredImage: {
    width: '100%',
    height: '100%',
  },
  ratingBadge: {
    position: 'absolute',
    top: 10,
    right: 10,
    backgroundColor: 'rgba(255, 255, 255, 0.9)',
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: 16,
    gap: 2,
  },
  ratingText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#292536',
    fontFamily: 'serif',
  },
  lockedBadge: {
    position: 'absolute',
    top: 10,
    left: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#7046A5',
    paddingHorizontal: 8,
    paddingVertical: 5,
    borderRadius: 12,
  },
  pricePill: {
    backgroundColor: 'transparent',
    paddingHorizontal: 0,
    paddingVertical: 0,
  },
  pricePillText: {
    color: '#ffffff',
    fontSize: 10,
    fontWeight: '700',
    fontFamily: 'serif',
  },
  ownedBadge: {
    position: 'absolute',
    top: 10,
    left: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#7046A5',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
  },
  ownedBadgeText: {
    color: '#ffffff',
    fontSize: 11,
    fontWeight: '700',
    fontFamily: 'DM Sans',
  },
  tagPill: {
    backgroundColor: '#EEE8F5',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 12,
    alignSelf: 'flex-start',
  },
  tagPillText: {
    color: '#7046A5',
    fontSize: 12,
    fontWeight: '600',
    fontFamily: 'serif',
  },
  timeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  clockIcon: {
    marginTop: 0.5,
  },
  timeText: {
    fontSize: 12,
    color: '#756390',
    fontFamily: 'serif',
  },
  courseAuthor: {
    fontSize: 11,
    color: '#756390',
    fontFamily: 'serif',
    marginTop: 3,
  },
  cardFooter: {
    gap: 7,
  },
  progressContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  progressBarBg: {
    flex: 1,
    height: 6,
    backgroundColor: '#EEE8F5',
    borderRadius: 3,
    overflow: 'hidden',
  },
  progressBarFill: {
    height: '100%',
    backgroundColor: '#7046A5',
    borderRadius: 3,
  },
  progressText: {
    fontSize: 10,
    fontWeight: '600',
    color: '#756390',
    fontFamily: 'serif',
    width: 28,
    textAlign: 'right',
  },
  buyBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: '#7046A5',
    minHeight: 34,
    borderRadius: 17,
    paddingHorizontal: 8,
    width: '100%',
  },
  buyBtnText: {
    color: '#ffffff',
    fontSize: 11,
    fontWeight: '700',
    fontFamily: 'serif',
  },
  popularGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
  },
  popularCard: {
    width: '48%',
    backgroundColor: '#ffffff',
    borderRadius: 18,
    borderWidth: 1,
    borderColor: '#EEE8F5',
    overflow: 'hidden',
    marginBottom: 16,
  },
  popularImageContainer: {
    width: '100%',
    height: 100,
    position: 'relative',
    backgroundColor: '#EEE8F5',
  },
  popularCardDetails: {
    padding: 10,
    gap: 7,
  },
  popularLevel: {
    alignSelf: 'flex-start',
    maxWidth: '100%',
    backgroundColor: '#F1E9FB',
    borderRadius: 10,
    paddingHorizontal: 7,
    paddingVertical: 3,
  },
  popularLevelText: {
    color: '#7046A5',
    fontSize: 9,
    fontWeight: '700',
  },
  popularCourseTitle: {
    color: '#3A275C',
    fontSize: 14,
    lineHeight: 17,
    fontWeight: '800',
    fontFamily: 'serif',
    minHeight: 34,
  },
  popularInstructor: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  popularAvatar: {
    width: 23,
    height: 23,
    borderRadius: 12,
  },
  popularInstructorName: {
    flex: 1,
    color: '#756390',
    fontSize: 10,
    fontFamily: 'serif',
  },
  emptyState: {
    alignItems: 'center',
    paddingVertical: 48,
    gap: 8,
  },
  emptyTitle: {
    fontSize: 20,
    fontWeight: '700',
    color: '#292536',
    fontFamily: 'serif',
  },
  emptySubtitle: {
    fontSize: 13,
    color: '#756390',
    textAlign: 'center',
    fontFamily: 'serif',
  },
  // ---- Modal ----
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.45)',
    justifyContent: 'flex-end',
    alignItems: 'center',
  },
  modalSheet: {
    width: '100%',
    maxWidth: 480,
    height: '92%',
    backgroundColor: '#ffffff',
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    overflow: 'hidden',
  },
  modalHero: {
    width: '100%',
    height: 220,
    backgroundColor: '#EEE8F5',
  },
  modalHeroScrim: {
    ...StyleSheet.absoluteFill,
    backgroundColor: 'rgba(0,0,0,0.15)',
  },
  modalClose: {
    position: 'absolute',
    top: 14,
    right: 14,
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: 'rgba(255,255,255,0.92)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalHeroBadge: {
    position: 'absolute',
    bottom: 14,
    left: 16,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(28,27,36,0.7)',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 10,
  },
  modalBody: {
    padding: 20,
  },
  modalTitle: {
    fontSize: 21,
    fontWeight: '800',
    color: '#292536',
    fontFamily: 'DM Sans',
    marginTop: 10,
    marginBottom: 10,
  },
  authorRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginBottom: 14,
  },
  authorAvatar: {
    width: 30,
    height: 30,
    borderRadius: 15,
  },
  authorName: {
    fontSize: 13,
    color: '#514B5D',
    fontWeight: '600',
    fontFamily: 'DM Sans',
  },
  statsRow: {
    flexDirection: 'row',
    gap: 10,
    marginBottom: 18,
  },
  statItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#EEE8F5',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 10,
  },
  statText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#292536',
    fontFamily: 'DM Sans',
  },
  modalSectionTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: '#292536',
    fontFamily: 'DM Sans',
    marginBottom: 8,
    marginTop: 4,
  },
  modalDescription: {
    fontSize: 13,
    color: '#756390',
    lineHeight: 20,
    fontFamily: 'DM Sans',
    marginBottom: 16,
  },
  lessonRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#EEE8F5',
  },
  lessonIndex: {
    width: 36,
    height: 36,
    borderRadius: 12,
    backgroundColor: '#EEE8F5',
    alignItems: 'center',
    justifyContent: 'center',
  },
  lessonTitle: {
    fontSize: 14,
    fontWeight: '600',
    color: '#292536',
    fontFamily: 'DM Sans',
  },
  lessonMeta: {
    fontSize: 11,
    color: '#756390',
    fontFamily: 'DM Sans',
    marginTop: 2,
  },
  modalFooter: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    padding: 16,
    paddingBottom: 24,
    backgroundColor: '#ffffff',
    borderTopWidth: 1,
    borderTopColor: '#EEE8F5',
  },
  ctaBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: '#7046A5',
    height: 52,
    borderRadius: 14,
  },
  ctaBtnText: {
    color: '#ffffff',
    fontSize: 15,
    fontWeight: '700',
    fontFamily: 'DM Sans',
  },
  tutorialPlayerContainer: {
    backgroundColor: '#ffffff',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#EEE8F5',
    overflow: 'hidden',
  },
  tutorialPlayerHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#7046A5',
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  tutorialPlayerHeaderText: {
    color: '#ffffff',
    fontSize: 13,
    fontWeight: '700',
    fontFamily: 'DM Sans',
  },
  tutorialPlayerBody: {
    padding: 16,
  },
  tutorialLessonTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#292536',
    marginBottom: 4,
    fontFamily: 'DM Sans',
  },
  tutorialLessonDesc: {
    fontSize: 13,
    color: '#756390',
    lineHeight: 18,
    marginBottom: 12,
    fontFamily: 'DM Sans',
  },
  linkBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#EEE8F5',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 8,
    marginBottom: 14,
  },
  linkText: {
    flex: 1,
    fontSize: 12,
    color: '#7046A5',
    fontWeight: '600',
    fontFamily: 'DM Sans',
  },
  watchNowBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: '#7046A5',
    height: 44,
    borderRadius: 12,
  },
  watchNowBtnText: {
    color: '#ffffff',
    fontSize: 14,
    fontWeight: '700',
    fontFamily: 'DM Sans',
  },
  watchPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#EEE8F5',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 10,
  },
  watchPillText: {
    color: '#7046A5',
    fontSize: 11,
    fontWeight: '700',
    fontFamily: 'DM Sans',
  },
  videoModalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.65)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 16,
  },
  videoModalCard: {
    width: '100%',
    maxWidth: 580,
    backgroundColor: '#ffffff',
    borderRadius: 20,
    overflow: 'hidden',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.3,
    shadowRadius: 15,
    elevation: 12,
  },
  videoModalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#7046A5',
    paddingHorizontal: 20,
    paddingVertical: 14,
  },
  videoModalTag: {
    fontSize: 11,
    color: '#EEE8F5',
    fontWeight: '600',
    fontFamily: 'DM Sans',
    textTransform: 'uppercase',
  },
  videoModalTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#ffffff',
    fontFamily: 'DM Sans',
    marginTop: 2,
  },
  videoModalClose: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: 'rgba(255,255,255,0.2)',
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: 12,
  },
  videoFrameContainer: {
    width: '100%',
    height: 300,
    backgroundColor: '#292536',
  },
  nativeVideoPlaceholder: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
    gap: 12,
  },
  nativeVideoText: {
    color: '#ffffff',
    fontSize: 15,
    fontWeight: '600',
    textAlign: 'center',
    fontFamily: 'DM Sans',
  },
  openExternalBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#ffffff',
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 12,
  },
  openExternalText: {
    color: '#7046A5',
    fontSize: 13,
    fontWeight: '700',
    fontFamily: 'DM Sans',
  },
  videoModalFooter: {
    padding: 18,
    backgroundColor: '#ffffff',
  },
  videoModalDesc: {
    fontSize: 13,
    color: '#756390',
    lineHeight: 18,
    marginBottom: 16,
    fontFamily: 'DM Sans',
  },
  videoActionRow: {
    flexDirection: 'row',
    gap: 12,
  },
  nextLessonBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: '#7046A5',
    height: 46,
    borderRadius: 12,
  },
  nextLessonBtnText: {
    color: '#ffffff',
    fontSize: 14,
    fontWeight: '700',
    fontFamily: 'DM Sans',
  },
  doneVideoBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: '#EEE8F5',
    height: 46,
    paddingHorizontal: 16,
    borderRadius: 12,
  },
  doneVideoBtnText: {
    color: '#2E9E5B',
    fontSize: 13,
    fontWeight: '700',
    fontFamily: 'DM Sans',
  },
});
